import NodeCache from 'node-cache';
import { writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export type CacheCategory =
  | 'activeListings'
  | 'soldComps'
  | 'publicRecords'
  | 'marketStats'
  | 'schools'
  | 'walkScores'
  | 'agentProfiles'
  | 'agentListings'
  | 'agentSalesHistory'
  | 'brokerages'
  | 'amenities'
  | 'commuteTimes'
  | 'polygonSearch'
  | 'radiusSearch';

interface CacheStats {
  hits: number;
  misses: number;
  keys: number;
}

interface CacheConfig {
  ttl: number;
  checkperiod: number;
}

const CACHE_CONFIGS: Record<CacheCategory, CacheConfig> = {
  activeListings: { ttl: 1800, checkperiod: 120 }, // 30 min
  soldComps: { ttl: 86400, checkperiod: 3600 }, // 24 hours
  publicRecords: { ttl: 604800, checkperiod: 86400 }, // 7 days
  marketStats: { ttl: 3600, checkperiod: 300 }, // 1 hour
  schools: { ttl: 604800, checkperiod: 86400 }, // 7 days
  walkScores: { ttl: 604800, checkperiod: 86400 }, // 7 days
  agentProfiles: { ttl: 86400, checkperiod: 3600 }, // 24 hours
  agentListings: { ttl: 3600, checkperiod: 300 }, // 1 hour
  agentSalesHistory: { ttl: 86400, checkperiod: 3600 }, // 24 hours
  brokerages: { ttl: 604800, checkperiod: 86400 }, // 7 days
  amenities: { ttl: 86400, checkperiod: 3600 }, // 24 hours
  commuteTimes: { ttl: 604800, checkperiod: 86400 }, // 7 days
  polygonSearch: { ttl: 900, checkperiod: 120 }, // 15 min
  radiusSearch: { ttl: 900, checkperiod: 120 }, // 15 min
};

export class CacheManager {
  private caches: Map<CacheCategory, NodeCache>;
  private stats: Map<CacheCategory, CacheStats>;
  private logPath: string;

  constructor(logPath: string = './cache-operations.log') {
    this.caches = new Map();
    this.stats = new Map();
    this.logPath = logPath;

    for (const [category, config] of Object.entries(CACHE_CONFIGS)) {
      const cache = new NodeCache({
        stdTTL: config.ttl,
        checkperiod: config.checkperiod,
        useClones: false,
      });

      this.caches.set(category as CacheCategory, cache);
      this.stats.set(category as CacheCategory, {
        hits: 0,
        misses: 0,
        keys: 0,
      });

      cache.on('set', (key: string) => {
        this.log('SET', category as CacheCategory, key);
        this.updateKeyCount(category as CacheCategory);
      });

      cache.on('del', (key: string) => {
        this.log('DEL', category as CacheCategory, key);
        this.updateKeyCount(category as CacheCategory);
      });

      cache.on('expired', (key: string) => {
        this.log('EXPIRED', category as CacheCategory, key);
        this.updateKeyCount(category as CacheCategory);
      });
    }

    this.initializeLog();
  }

  private initializeLog(): void {
    try {
      if (!existsSync(this.logPath)) {
        const header = `# Cache Operations Log - Initialized ${new Date().toISOString()}\n`;
        writeFileSync(this.logPath, header, { encoding: 'utf-8' });
      }
    } catch (error) {
      throw new Error(
        `Failed to initialize cache log: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private log(
    operation: string,
    category: CacheCategory,
    key: string,
    error?: Error
  ): void {
    try {
      const timestamp = new Date().toISOString();
      const logEntry = error
        ? `${timestamp} | ${operation} | ${category} | ${key} | ERROR: ${error.message}\n`
        : `${timestamp} | ${operation} | ${category} | ${key}\n`;

      appendFileSync(this.logPath, logEntry, { encoding: 'utf-8' });
    } catch (writeError) {
      throw new Error(
        `Failed to write cache log: ${writeError instanceof Error ? writeError.message : String(writeError)}`
      );
    }
  }

  private updateKeyCount(category: CacheCategory): void {
    const cache = this.caches.get(category);
    const stats = this.stats.get(category);
    if (cache && stats) {
      stats.keys = cache.keys().length;
    }
  }

  private validateCategory(category: CacheCategory): void {
    if (!this.caches.has(category)) {
      throw new Error(`Invalid cache category: ${category}`);
    }
  }

  get<T>(category: CacheCategory, key: string): T | undefined {
    this.validateCategory(category);

    const cache = this.caches.get(category);
    const stats = this.stats.get(category);

    if (!cache || !stats) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    const value = cache.get<T>(key);

    if (value !== undefined) {
      stats.hits++;
      this.log('HIT', category, key);
      return value;
    }

    stats.misses++;
    this.log('MISS', category, key);
    return undefined;
  }

  set(
    category: CacheCategory,
    key: string,
    value: unknown,
    ttl?: number
  ): boolean {
    this.validateCategory(category);

    const cache = this.caches.get(category);

    if (!cache) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    try {
      const success = cache.set(key, value, ttl ?? 0);
      if (!success) {
        throw new Error('Cache set operation failed');
      }
      return success;
    } catch (error) {
      this.log('SET', category, key, error as Error);
      throw new Error(
        `Failed to set cache: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  has(category: CacheCategory, key: string): boolean {
    this.validateCategory(category);

    const cache = this.caches.get(category);

    if (!cache) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    return cache.has(key);
  }

  del(category: CacheCategory, key: string): number {
    this.validateCategory(category);

    const cache = this.caches.get(category);

    if (!cache) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    return cache.del(key);
  }

  delPattern(category: CacheCategory, pattern: string): number {
    this.validateCategory(category);

    const cache = this.caches.get(category);

    if (!cache) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    try {
      const regex = new RegExp(pattern);
      const allKeys = cache.keys();
      const matchingKeys = allKeys.filter((key) => regex.test(key));

      if (matchingKeys.length === 0) {
        this.log('DEL_PATTERN', category, `${pattern} (0 matches)`);
        return 0;
      }

      const deletedCount = cache.del(matchingKeys);
      this.log('DEL_PATTERN', category, `${pattern} (${deletedCount} deleted)`);
      return deletedCount;
    } catch (error) {
      this.log('DEL_PATTERN', category, pattern, error as Error);
      throw new Error(
        `Failed to delete by pattern: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  getStats(): Record<CacheCategory, CacheStats> {
    const result = {} as Record<CacheCategory, CacheStats>;

    Array.from(this.stats.entries()).forEach(([category, stats]) => {
      const cache = this.caches.get(category);
      if (cache) {
        result[category] = {
          hits: stats.hits,
          misses: stats.misses,
          keys: cache.keys().length,
        };
      }
    });

    return result;
  }

  clear(category: CacheCategory): void {
    this.validateCategory(category);

    const cache = this.caches.get(category);

    if (!cache) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    cache.flushAll();
    this.log('CLEAR', category, 'all');
  }

  clearAll(): void {
    Array.from(this.caches.keys()).forEach((category) => {
      this.clear(category);
    });
  }

  getTTL(category: CacheCategory, key: string): number | undefined {
    this.validateCategory(category);

    const cache = this.caches.get(category);

    if (!cache) {
      throw new Error(`Cache not initialized for category: ${category}`);
    }

    return cache.getTtl(key);
  }

  setActiveListingsTTL(minutes: number): void {
    if (minutes < 15 || minutes > 30) {
      throw new Error('Active listings TTL must be between 15 and 30 minutes');
    }

    const cache = this.caches.get('activeListings');
    if (!cache) {
      throw new Error('Active listings cache not initialized');
    }

    const newConfig = {
      stdTTL: minutes * 60,
      checkperiod: Math.min(minutes * 60, 120),
      useClones: false,
    };

    const newCache = new NodeCache(newConfig);
    const oldKeys = cache.keys();

    for (const key of oldKeys) {
      const value = cache.get(key);
      if (value !== undefined) {
        newCache.set(key, value);
      }
    }

    this.caches.set('activeListings', newCache);
    this.log('CONFIG', 'activeListings', `TTL set to ${minutes} minutes`);
  }
}
