/**
 * Get Listing Photos Tool
 * Retrieves all photos for a specific listing
 */

import { z } from 'zod';
import { readFile } from 'fs/promises';
import { BrowserPool } from '../../scrapers/browser-pool.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { IdxBrokerParser } from '../../scrapers/idx-broker-parser.js';
import { ShowcaseIdxParser } from '../../scrapers/showcase-idx-parser.js';
import { DiverseSolutionsParser } from '../../scrapers/diverse-solutions-parser.js';
import { logger } from '../../utils/logger.js';
import { NotFoundError, NetworkError } from '../../utils/errors.js';
import type { Photo } from '../../types/listing.js';
import { PhotoSchema } from '../../types/listing.js';

interface BrokerConfig {
  id: string;
  url: string;
  market: string;
  idxPlatform: 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom';
  weight: number;
  lastUsed: number;
  failureCount: number;
  status: 'active' | 'inactive' | 'blocked';
}

interface BrokerSourceConfig {
  brokers: BrokerConfig[];
}

export const GetListingPhotosInputSchema = z.object({
  listingUrl: z.string().url('Valid listing URL is required'),
  bypassCache: z.boolean().optional().default(false),
});

export type GetListingPhotosInput = z.infer<typeof GetListingPhotosInputSchema>;

export interface GetListingPhotosOutput {
  photos: Photo[];
  totalCount: number;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Get all photos for a listing with caching
 */
export async function getListingPhotos(
  input: GetListingPhotosInput,
  browserPool: BrowserPool,
  cache: CacheManager,
  configPath: string = '/home/groot/daddy/mlsscrape/config/broker-sources.json'
): Promise<GetListingPhotosOutput> {
  const startTime = Date.now();

  const validatedInput = GetListingPhotosInputSchema.parse(input);

  const cacheKey = `photos:${validatedInput.listingUrl}`;

  if (!validatedInput.bypassCache) {
    const cached = cache.get<Photo[]>('activeListings', cacheKey);
    if (cached !== undefined) {
      logger.info('Cache hit for listing photos', { listingUrl: validatedInput.listingUrl });
      return {
        photos: cached,
        totalCount: cached.length,
        executionTimeMs: Date.now() - startTime,
        cached: true,
      };
    }
  }

  const configData = await readFile(configPath, 'utf-8');
  const config: BrokerSourceConfig = JSON.parse(configData);

  const broker = findBrokerByUrl(config.brokers, validatedInput.listingUrl);

  if (broker === undefined) {
    throw new NotFoundError('No broker found for listing URL', {
      listingUrl: validatedInput.listingUrl
    });
  }

  const brokerSource = {
    id: broker.id,
    name: broker.id,
    baseUrl: broker.url,
    searchUrl: broker.url,
    listingUrlPattern: /.*/,
    enabled: broker.status === 'active',
    rateLimit: 20,
    selectors: {
      listingCard: '',
      price: '',
      address: '',
      beds: '',
      baths: '',
      sqft: '',
      photo: '',
      detailsUrl: ''
    }
  };

  const { page, release } = await browserPool.acquirePage(brokerSource);

  try {
    await page.goto(validatedInput.listingUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    });

    let photos: Photo[];

    if (broker.idxPlatform === 'idx-broker') {
      const parser = new IdxBrokerParser();
      photos = await parser.parseListingPhotos(page);
    } else if (broker.idxPlatform === 'showcase-idx') {
      const parser = new ShowcaseIdxParser();
      photos = await parser.parseListingPhotos(page);
    } else if (broker.idxPlatform === 'diverse-solutions') {
      const parser = new DiverseSolutionsParser();
      photos = await parser.parseListingPhotos(page);
    } else {
      throw new NetworkError('Unsupported IDX platform', {
        platform: broker.idxPlatform
      });
    }

    const validatedPhotos = photos.map((photo, index) => {
      try {
        return PhotoSchema.parse(photo);
      } catch (error) {
        logger.warn('Invalid photo data', {
          photoIndex: index,
          error: error instanceof Error ? error.message : String(error)
        });
        return undefined;
      }
    }).filter((photo): photo is Photo => photo !== undefined);

    cache.set('activeListings', cacheKey, validatedPhotos, 3600);

    logger.info('Scraped listing photos', {
      listingUrl: validatedInput.listingUrl,
      photoCount: validatedPhotos.length
    });

    return {
      photos: validatedPhotos,
      totalCount: validatedPhotos.length,
      executionTimeMs: Date.now() - startTime,
      cached: false,
    };

  } finally {
    await release();
  }
}

function findBrokerByUrl(brokers: BrokerConfig[], listingUrl: string): BrokerConfig | undefined {
  const url = new URL(listingUrl);
  const hostname = url.hostname;

  return brokers.find(broker => {
    try {
      const brokerUrl = new URL(broker.url);
      return brokerUrl.hostname === hostname && broker.status === 'active';
    } catch {
      return false;
    }
  });
}
