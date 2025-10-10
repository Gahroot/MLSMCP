/**
 * Get Open Houses Tool
 * Retrieves open house schedule for a specific listing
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
import type { OpenHouse } from '../../types/listing.js';
import { OpenHouseSchema } from '../../types/listing.js';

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

export const GetOpenHousesInputSchema = z.object({
  listingUrl: z.string().url('Valid listing URL is required'),
  bypassCache: z.boolean().optional().default(false),
});

export type GetOpenHousesInput = z.infer<typeof GetOpenHousesInputSchema>;

export interface GetOpenHousesOutput {
  openHouses: OpenHouse[];
  totalCount: number;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Get open house schedule with caching
 */
export async function getOpenHouses(
  input: GetOpenHousesInput,
  browserPool: BrowserPool,
  cache: CacheManager,
  configPath: string = '/home/groot/daddy/mlsscrape/config/broker-sources.json'
): Promise<GetOpenHousesOutput> {
  const startTime = Date.now();

  const validatedInput = GetOpenHousesInputSchema.parse(input);

  const cacheKey = `openhouses:${validatedInput.listingUrl}`;

  if (!validatedInput.bypassCache) {
    const cached = cache.get<OpenHouse[]>('activeListings', cacheKey);
    if (cached !== undefined) {
      logger.info('Cache hit for open houses', { listingUrl: validatedInput.listingUrl });
      return {
        openHouses: cached,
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

    let openHouses: OpenHouse[];

    if (broker.idxPlatform === 'idx-broker') {
      const parser = new IdxBrokerParser();
      openHouses = await parser.parseOpenHouses(page);
    } else if (broker.idxPlatform === 'showcase-idx') {
      const parser = new ShowcaseIdxParser();
      openHouses = await parser.parseOpenHouses(page);
    } else if (broker.idxPlatform === 'diverse-solutions') {
      const parser = new DiverseSolutionsParser();
      openHouses = await parser.parseOpenHouses(page);
    } else {
      throw new NetworkError('Unsupported IDX platform', {
        platform: broker.idxPlatform
      });
    }

    const validatedOpenHouses = openHouses.map((oh, index) => {
      try {
        return OpenHouseSchema.parse(oh);
      } catch (error) {
        logger.warn('Invalid open house data', {
          index,
          error: error instanceof Error ? error.message : String(error)
        });
        return undefined;
      }
    }).filter((oh): oh is OpenHouse => oh !== undefined);

    cache.set('activeListings', cacheKey, validatedOpenHouses, 3600);

    logger.info('Scraped open houses', {
      listingUrl: validatedInput.listingUrl,
      openHouseCount: validatedOpenHouses.length
    });

    return {
      openHouses: validatedOpenHouses,
      totalCount: validatedOpenHouses.length,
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
