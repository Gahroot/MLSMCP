/**
 * Get Price History Tool
 * Retrieves price history for a specific listing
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
import type { PriceHistory } from '../../types/listing.js';
import { PriceHistorySchema } from '../../types/listing.js';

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

export const GetPriceHistoryInputSchema = z.object({
  listingUrl: z.string().url('Valid listing URL is required'),
  bypassCache: z.boolean().optional().default(false),
});

export type GetPriceHistoryInput = z.infer<typeof GetPriceHistoryInputSchema>;

export interface GetPriceHistoryOutput {
  priceHistory: PriceHistory[];
  totalCount: number;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Get price history with caching
 */
export async function getPriceHistory(
  input: GetPriceHistoryInput,
  browserPool: BrowserPool,
  cache: CacheManager,
  configPath: string = '/home/groot/daddy/mlsscrape/config/broker-sources.json'
): Promise<GetPriceHistoryOutput> {
  const startTime = Date.now();

  const validatedInput = GetPriceHistoryInputSchema.parse(input);

  const cacheKey = `pricehistory:${validatedInput.listingUrl}`;

  if (!validatedInput.bypassCache) {
    const cached = cache.get<PriceHistory[]>('activeListings', cacheKey);
    if (cached !== undefined) {
      logger.info('Cache hit for price history', { listingUrl: validatedInput.listingUrl });
      return {
        priceHistory: cached,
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

    let priceHistory: PriceHistory[];

    if (broker.idxPlatform === 'idx-broker') {
      const parser = new IdxBrokerParser();
      priceHistory = await parser.parsePriceHistory(page);
    } else if (broker.idxPlatform === 'showcase-idx') {
      const parser = new ShowcaseIdxParser();
      priceHistory = await parser.parsePriceHistory(page);
    } else if (broker.idxPlatform === 'diverse-solutions') {
      const parser = new DiverseSolutionsParser();
      priceHistory = await parser.parsePriceHistory(page);
    } else {
      throw new NetworkError('Unsupported IDX platform', {
        platform: broker.idxPlatform
      });
    }

    const validatedPriceHistory = priceHistory.map((ph, index) => {
      try {
        return PriceHistorySchema.parse(ph);
      } catch (error) {
        logger.warn('Invalid price history data', {
          index,
          error: error instanceof Error ? error.message : String(error)
        });
        return undefined;
      }
    }).filter((ph): ph is PriceHistory => ph !== undefined);

    cache.set('activeListings', cacheKey, validatedPriceHistory, 3600);

    logger.info('Scraped price history', {
      listingUrl: validatedInput.listingUrl,
      entryCount: validatedPriceHistory.length
    });

    return {
      priceHistory: validatedPriceHistory,
      totalCount: validatedPriceHistory.length,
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
