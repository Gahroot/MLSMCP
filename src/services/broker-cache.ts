/**
 * Persistent cache for discovered brokers
 * Stores discovered brokers to avoid rediscovery on every query
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { logger } from '../utils/logger.js';

interface CachedBroker {
  url: string;
  name: string;
  domain: string;
  platform: 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom' | 'unknown';
  confidence: number;
  score: number;
  discoveredAt: number; // timestamp
  lastUsed: number; // timestamp
  successCount: number;
  failureCount: number;
}

interface BrokerCacheData {
  markets: Record<string, CachedBroker[]>;
}

const DEFAULT_CACHE_PATH = join(process.cwd(), 'data', 'discovered-brokers.json');
const CACHE_TTL_DAYS = 7;

/**
 * Load broker cache from disk
 */
async function loadCache(cachePath: string = DEFAULT_CACHE_PATH): Promise<BrokerCacheData> {
  try {
    const data = await readFile(cachePath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    // Cache file doesn't exist or is corrupted
    logger.debug('Broker cache not found or corrupted, starting fresh', {
      cachePath,
      error: error instanceof Error ? error.message : String(error),
    });
    return { markets: {} };
  }
}

/**
 * Save broker cache to disk
 */
async function saveCache(cache: BrokerCacheData, cachePath: string = DEFAULT_CACHE_PATH): Promise<void> {
  try {
    // Ensure directory exists
    await mkdir(dirname(cachePath), { recursive: true });

    await writeFile(cachePath, JSON.stringify(cache, null, 2), 'utf-8');
    logger.debug('Broker cache saved', { cachePath });
  } catch (error) {
    logger.error('Failed to save broker cache', {
      cachePath,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Get cached brokers for a market
 */
export async function getCachedBrokers(
  market: string,
  cachePath?: string
): Promise<CachedBroker[] | null> {
  const cache = await loadCache(cachePath);

  const brokers = cache.markets[market];

  if (!brokers || brokers.length === 0) {
    return null;
  }

  // Check if cache is expired
  const now = Date.now();
  const ttlMs = CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;

  const validBrokers = brokers.filter((broker) => {
    const age = now - broker.discoveredAt;
    return age < ttlMs;
  });

  if (validBrokers.length === 0) {
    logger.info('Cached brokers expired', { market, expired: brokers.length });
    return null;
  }

  // Update lastUsed timestamp
  for (const broker of validBrokers) {
    broker.lastUsed = now;
  }

  // Save updated cache
  cache.markets[market] = validBrokers;
  await saveCache(cache, cachePath);

  logger.info('Retrieved cached brokers', { market, count: validBrokers.length });

  return validBrokers;
}

/**
 * Cache discovered brokers for a market
 */
export async function cacheBrokers(
  market: string,
  brokers: Array<{
    url: string;
    name: string;
    domain: string;
    platform: 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom' | 'unknown';
    confidence: number;
    score: number;
  }>,
  cachePath?: string
): Promise<void> {
  const cache = await loadCache(cachePath);

  const now = Date.now();

  // Convert to cached format
  const cachedBrokers: CachedBroker[] = brokers.map((broker) => ({
    ...broker,
    discoveredAt: now,
    lastUsed: now,
    successCount: 0,
    failureCount: 0,
  }));

  cache.markets[market] = cachedBrokers;

  await saveCache(cache, cachePath);

  logger.info('Cached discovered brokers', { market, count: cachedBrokers.length });
}

/**
 * Update broker success/failure stats
 */
export async function updateBrokerStats(
  market: string,
  domain: string,
  success: boolean,
  cachePath?: string
): Promise<void> {
  const cache = await loadCache(cachePath);

  const brokers = cache.markets[market];

  if (!brokers) {
    return;
  }

  const broker = brokers.find((b) => b.domain === domain);

  if (!broker) {
    return;
  }

  if (success) {
    broker.successCount++;
  } else {
    broker.failureCount++;
  }

  await saveCache(cache, cachePath);

  logger.debug('Updated broker stats', {
    market,
    domain,
    success,
    successCount: broker.successCount,
    failureCount: broker.failureCount,
  });
}

/**
 * Clear expired cache entries
 */
export async function cleanupCache(cachePath?: string): Promise<void> {
  const cache = await loadCache(cachePath);

  const now = Date.now();
  const ttlMs = CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;

  let totalRemoved = 0;

  for (const [market, brokers] of Object.entries(cache.markets)) {
    const validBrokers = brokers.filter((broker) => {
      const age = now - broker.discoveredAt;
      return age < ttlMs;
    });

    const removed = brokers.length - validBrokers.length;
    totalRemoved += removed;

    if (validBrokers.length === 0) {
      delete cache.markets[market];
    } else {
      cache.markets[market] = validBrokers;
    }
  }

  if (totalRemoved > 0) {
    await saveCache(cache, cachePath);
    logger.info('Cleaned up expired broker cache entries', { removed: totalRemoved });
  }
}
