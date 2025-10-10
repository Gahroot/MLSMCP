/**
 * Get Listing Details Tool
 * Retrieves full listing details for a specific property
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
import type { ListingData } from '../../types/listing.js';
import { ListingDataSchema } from '../../types/listing.js';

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

export const GetListingDetailsInputSchema = z.object({
  listingUrl: z.string().url('Valid listing URL is required'),
  bypassCache: z.boolean().optional().default(false),
});

export type GetListingDetailsInput = z.infer<typeof GetListingDetailsInputSchema>;

export interface GetListingDetailsOutput {
  listing: ListingData;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Get full listing details with caching
 */
export async function getListingDetails(
  input: GetListingDetailsInput,
  browserPool: BrowserPool,
  cache: CacheManager,
  configPath: string = '/home/groot/daddy/mlsscrape/config/broker-sources.json'
): Promise<GetListingDetailsOutput> {
  const startTime = Date.now();

  const validatedInput = GetListingDetailsInputSchema.parse(input);

  const cacheKey = `listing:${validatedInput.listingUrl}`;

  if (!validatedInput.bypassCache) {
    const cached = cache.get<ListingData>('activeListings', cacheKey);
    if (cached !== undefined) {
      logger.info('Cache hit for listing details', { listingUrl: validatedInput.listingUrl });
      return {
        listing: cached,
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

    let listing: ListingData;

    if (broker.idxPlatform === 'idx-broker') {
      const parser = new IdxBrokerParser();
      listing = await parser.parseListingDetails(page, validatedInput.listingUrl);
    } else if (broker.idxPlatform === 'showcase-idx') {
      const parser = new ShowcaseIdxParser();
      listing = await parser.parseListingDetails(page, validatedInput.listingUrl);
    } else if (broker.idxPlatform === 'diverse-solutions') {
      const parser = new DiverseSolutionsParser();
      listing = await parser.parseListingDetails(page, validatedInput.listingUrl);
    } else {
      throw new NetworkError('Unsupported IDX platform', {
        platform: broker.idxPlatform
      });
    }

    const validatedListing = ListingDataSchema.parse(listing) as ListingData;

    cache.set('activeListings', cacheKey, validatedListing, 1800);

    logger.info('Scraped listing details', {
      listingUrl: validatedInput.listingUrl,
      brokerId: broker.id
    });

    return {
      listing: validatedListing,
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
