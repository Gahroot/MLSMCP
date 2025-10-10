import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CacheManager } from '../src/cache/cache-manager';
import { existsSync, unlinkSync, readFileSync } from 'fs';

describe('CacheManager', () => {
  let cacheManager: CacheManager;
  const testLogPath = './test-cache-operations.log';

  beforeEach(() => {
    cacheManager = new CacheManager(testLogPath);
  });

  afterEach(() => {
    if (existsSync(testLogPath)) {
      unlinkSync(testLogPath);
    }
  });

  describe('initialization', () => {
    it('should create log file on initialization', () => {
      expect(existsSync(testLogPath)).toBe(true);
    });

    it('should initialize all cache categories', () => {
      const stats = cacheManager.getStats();
      const categories = [
        'activeListings',
        'soldComps',
        'publicRecords',
        'marketStats',
        'schools',
        'walkScores',
      ] as const;

      for (const category of categories) {
        expect(stats[category]).toBeDefined();
        expect(stats[category].hits).toBe(0);
        expect(stats[category].misses).toBe(0);
        expect(stats[category].keys).toBe(0);
      }
    });

    it('should throw error if log initialization fails', () => {
      expect(() => new CacheManager('/invalid/path/log.txt')).toThrow(
        /Failed to initialize cache log/
      );
    });
  });

  describe('set and get operations', () => {
    it('should set and get string value', () => {
      const key = 'test-key';
      const value = 'test-value';

      const setResult = cacheManager.set('marketStats', key, value);
      expect(setResult).toBe(true);

      const retrieved = cacheManager.get<string>('marketStats', key);
      expect(retrieved).toBe(value);
    });

    it('should set and get object value', () => {
      const key = 'listing-123';
      const value = {
        id: '123',
        price: 500000,
        address: '123 Main St',
        bedrooms: 3,
        bathrooms: 2,
      };

      cacheManager.set('activeListings', key, value);
      const retrieved = cacheManager.get<typeof value>('activeListings', key);

      expect(retrieved).toEqual(value);
    });

    it('should set and get array value', () => {
      const key = 'comps-area-west';
      const value = [
        { price: 450000, soldDate: '2024-01-01' },
        { price: 475000, soldDate: '2024-01-15' },
        { price: 490000, soldDate: '2024-02-01' },
      ];

      cacheManager.set('soldComps', key, value);
      const retrieved = cacheManager.get<typeof value>('soldComps', key);

      expect(retrieved).toEqual(value);
    });

    it('should return undefined for non-existent key', () => {
      const retrieved = cacheManager.get<string>('marketStats', 'non-existent');
      expect(retrieved).toBeUndefined();
    });

    it('should use custom TTL when provided', () => {
      const key = 'short-lived';
      const value = 'expires-soon';
      const customTTL = 5; // 5 seconds

      cacheManager.set('marketStats', key, value, customTTL);

      const ttl = cacheManager.getTTL('marketStats', key);
      expect(ttl).toBeDefined();
      expect(ttl).toBeGreaterThan(0);
    });

    it('should throw error for invalid category', () => {
      expect(() =>
        cacheManager.set('invalidCategory' as any, 'key', 'value')
      ).toThrow(/Invalid cache category/);
    });
  });

  describe('has operation', () => {
    it('should return true for existing key', () => {
      const key = 'test-key';
      cacheManager.set('schools', key, { name: 'Test School' });

      expect(cacheManager.has('schools', key)).toBe(true);
    });

    it('should return false for non-existent key', () => {
      expect(cacheManager.has('schools', 'non-existent')).toBe(false);
    });
  });

  describe('del operation', () => {
    it('should delete existing key', () => {
      const key = 'to-delete';
      cacheManager.set('walkScores', key, { score: 85 });

      expect(cacheManager.has('walkScores', key)).toBe(true);

      const deleteCount = cacheManager.del('walkScores', key);
      expect(deleteCount).toBe(1);
      expect(cacheManager.has('walkScores', key)).toBe(false);
    });

    it('should return 0 when deleting non-existent key', () => {
      const deleteCount = cacheManager.del('walkScores', 'non-existent');
      expect(deleteCount).toBe(0);
    });

    it('should delete multiple keys', () => {
      cacheManager.set('publicRecords', 'key1', { data: 'a' });
      cacheManager.set('publicRecords', 'key2', { data: 'b' });

      cacheManager.del('publicRecords', 'key1');
      cacheManager.del('publicRecords', 'key2');

      expect(cacheManager.has('publicRecords', 'key1')).toBe(false);
      expect(cacheManager.has('publicRecords', 'key2')).toBe(false);
    });
  });

  describe('delPattern operation', () => {
    beforeEach(() => {
      cacheManager.set('marketStats', 'market_area1', { avg: 450000 });
      cacheManager.set('marketStats', 'market_area2', { avg: 500000 });
      cacheManager.set('marketStats', 'market_area3', { avg: 525000 });
      cacheManager.set('marketStats', 'stats_general', { count: 100 });
    });

    it('should delete keys matching pattern', () => {
      const deletedCount = cacheManager.delPattern('marketStats', '^market_');
      expect(deletedCount).toBe(3);

      expect(cacheManager.has('marketStats', 'market_area1')).toBe(false);
      expect(cacheManager.has('marketStats', 'market_area2')).toBe(false);
      expect(cacheManager.has('marketStats', 'market_area3')).toBe(false);
      expect(cacheManager.has('marketStats', 'stats_general')).toBe(true);
    });

    it('should return 0 when no keys match pattern', () => {
      const deletedCount = cacheManager.delPattern(
        'marketStats',
        '^nonexistent_'
      );
      expect(deletedCount).toBe(0);
    });

    it('should handle complex regex patterns', () => {
      cacheManager.set('soldComps', 'comp_2024_01', { price: 450000 });
      cacheManager.set('soldComps', 'comp_2024_02', { price: 475000 });
      cacheManager.set('soldComps', 'comp_2023_12', { price: 440000 });

      const deletedCount = cacheManager.delPattern('soldComps', '_2024_');
      expect(deletedCount).toBe(2);

      expect(cacheManager.has('soldComps', 'comp_2023_12')).toBe(true);
    });

    it('should throw error for invalid regex pattern', () => {
      expect(() => cacheManager.delPattern('marketStats', '[')).toThrow(
        /Failed to delete by pattern/
      );
    });
  });

  describe('getStats operation', () => {
    it('should track hits correctly', () => {
      const key = 'test-key';
      cacheManager.set('schools', key, { name: 'School' });

      cacheManager.get('schools', key);
      cacheManager.get('schools', key);
      cacheManager.get('schools', key);

      const stats = cacheManager.getStats();
      expect(stats.schools.hits).toBe(3);
      expect(stats.schools.misses).toBe(0);
    });

    it('should track misses correctly', () => {
      cacheManager.get('schools', 'key1');
      cacheManager.get('schools', 'key2');

      const stats = cacheManager.getStats();
      expect(stats.schools.hits).toBe(0);
      expect(stats.schools.misses).toBe(2);
    });

    it('should track key count correctly', () => {
      cacheManager.set('activeListings', 'key1', { id: '1' });
      cacheManager.set('activeListings', 'key2', { id: '2' });
      cacheManager.set('activeListings', 'key3', { id: '3' });

      const stats = cacheManager.getStats();
      expect(stats.activeListings.keys).toBe(3);
    });

    it('should update key count after deletion', () => {
      cacheManager.set('walkScores', 'key1', { score: 85 });
      cacheManager.set('walkScores', 'key2', { score: 90 });

      let stats = cacheManager.getStats();
      expect(stats.walkScores.keys).toBe(2);

      cacheManager.del('walkScores', 'key1');

      stats = cacheManager.getStats();
      expect(stats.walkScores.keys).toBe(1);
    });

    it('should provide stats for all categories', () => {
      const stats = cacheManager.getStats();

      expect(stats.activeListings).toBeDefined();
      expect(stats.soldComps).toBeDefined();
      expect(stats.publicRecords).toBeDefined();
      expect(stats.marketStats).toBeDefined();
      expect(stats.schools).toBeDefined();
      expect(stats.walkScores).toBeDefined();
    });
  });

  describe('clear operations', () => {
    it('should clear single category', () => {
      cacheManager.set('marketStats', 'key1', { data: 'a' });
      cacheManager.set('marketStats', 'key2', { data: 'b' });
      cacheManager.set('schools', 'key3', { data: 'c' });

      cacheManager.clear('marketStats');

      expect(cacheManager.has('marketStats', 'key1')).toBe(false);
      expect(cacheManager.has('marketStats', 'key2')).toBe(false);
      expect(cacheManager.has('schools', 'key3')).toBe(true);
    });

    it('should clear all categories', () => {
      cacheManager.set('marketStats', 'key1', { data: 'a' });
      cacheManager.set('schools', 'key2', { data: 'b' });
      cacheManager.set('walkScores', 'key3', { data: 'c' });

      cacheManager.clearAll();

      const stats = cacheManager.getStats();
      expect(stats.marketStats.keys).toBe(0);
      expect(stats.schools.keys).toBe(0);
      expect(stats.walkScores.keys).toBe(0);
    });
  });

  describe('TTL operations', () => {
    it('should get TTL for existing key with explicit TTL', () => {
      const key = 'test-key';
      const customTTL = 300; // 5 minutes
      cacheManager.set('marketStats', key, { data: 'test' }, customTTL);

      const ttl = cacheManager.getTTL('marketStats', key);
      expect(ttl).toBeDefined();
      expect(ttl).toBeGreaterThan(0);
    });

    it('should return undefined for non-existent key', () => {
      const ttl = cacheManager.getTTL('marketStats', 'non-existent');
      expect(ttl).toBeUndefined();
    });
  });

  describe('setActiveListingsTTL operation', () => {
    it('should set custom TTL for activeListings', () => {
      const newTTL = 20; // 20 minutes

      cacheManager.set('activeListings', 'test-key', { id: '123' });
      cacheManager.setActiveListingsTTL(newTTL);

      const key = 'new-key';
      cacheManager.set('activeListings', key, { id: '456' });

      const ttl = cacheManager.getTTL('activeListings', key);
      expect(ttl).toBeDefined();
    });

    it('should preserve existing keys when updating TTL', () => {
      cacheManager.set('activeListings', 'key1', { id: '1' });
      cacheManager.set('activeListings', 'key2', { id: '2' });

      cacheManager.setActiveListingsTTL(25);

      expect(cacheManager.has('activeListings', 'key1')).toBe(true);
      expect(cacheManager.has('activeListings', 'key2')).toBe(true);
    });

    it('should throw error for TTL below 15 minutes', () => {
      expect(() => cacheManager.setActiveListingsTTL(10)).toThrow(
        /TTL must be between 15 and 30 minutes/
      );
    });

    it('should throw error for TTL above 30 minutes', () => {
      expect(() => cacheManager.setActiveListingsTTL(35)).toThrow(
        /TTL must be between 15 and 30 minutes/
      );
    });
  });

  describe('logging', () => {
    it('should log SET operations', () => {
      cacheManager.set('marketStats', 'test-key', { data: 'test' });

      const logContent = readFileSync(testLogPath, 'utf-8');
      expect(logContent).toContain('SET');
      expect(logContent).toContain('marketStats');
      expect(logContent).toContain('test-key');
    });

    it('should log HIT operations', () => {
      cacheManager.set('schools', 'test-key', { name: 'School' });
      cacheManager.get('schools', 'test-key');

      const logContent = readFileSync(testLogPath, 'utf-8');
      expect(logContent).toContain('HIT');
      expect(logContent).toContain('schools');
    });

    it('should log MISS operations', () => {
      cacheManager.get('walkScores', 'non-existent');

      const logContent = readFileSync(testLogPath, 'utf-8');
      expect(logContent).toContain('MISS');
      expect(logContent).toContain('walkScores');
    });

    it('should log DEL operations', () => {
      cacheManager.set('publicRecords', 'test-key', { data: 'test' });
      cacheManager.del('publicRecords', 'test-key');

      const logContent = readFileSync(testLogPath, 'utf-8');
      expect(logContent).toContain('DEL');
      expect(logContent).toContain('publicRecords');
    });

    it('should log DEL_PATTERN operations', () => {
      cacheManager.set('marketStats', 'market_1', { data: 'a' });
      cacheManager.delPattern('marketStats', '^market_');

      const logContent = readFileSync(testLogPath, 'utf-8');
      expect(logContent).toContain('DEL_PATTERN');
      expect(logContent).toContain('market_');
    });

    it('should log CLEAR operations', () => {
      cacheManager.clear('soldComps');

      const logContent = readFileSync(testLogPath, 'utf-8');
      expect(logContent).toContain('CLEAR');
      expect(logContent).toContain('soldComps');
    });
  });

  describe('error handling', () => {
    it('should throw error when getting from invalid category', () => {
      expect(() =>
        cacheManager.get('invalidCategory' as any, 'key')
      ).toThrow(/Invalid cache category/);
    });

    it('should throw error when deleting from invalid category', () => {
      expect(() =>
        cacheManager.del('invalidCategory' as any, 'key')
      ).toThrow(/Invalid cache category/);
    });

    it('should throw error when checking has on invalid category', () => {
      expect(() =>
        cacheManager.has('invalidCategory' as any, 'key')
      ).toThrow(/Invalid cache category/);
    });

    it('should throw error when clearing invalid category', () => {
      expect(() => cacheManager.clear('invalidCategory' as any)).toThrow(
        /Invalid cache category/
      );
    });

    it('should throw error when getting TTL from invalid category', () => {
      expect(() =>
        cacheManager.getTTL('invalidCategory' as any, 'key')
      ).toThrow(/Invalid cache category/);
    });
  });

  describe('performance with useClones: false', () => {
    it('should return reference to cached object (not clone)', () => {
      const key = 'test-obj';
      const value = { id: '123', data: [1, 2, 3] };

      cacheManager.set('marketStats', key, value);
      const retrieved1 = cacheManager.get<typeof value>('marketStats', key);
      const retrieved2 = cacheManager.get<typeof value>('marketStats', key);

      expect(retrieved1).toBe(retrieved2);
    });
  });

  describe('concurrent operations', () => {
    it('should handle multiple simultaneous sets', () => {
      const operations = Array.from({ length: 100 }, (_, i) => {
        cacheManager.set('activeListings', `listing-${i}`, {
          id: i,
          price: 500000 + i * 1000,
        });
      });

      const stats = cacheManager.getStats();
      expect(stats.activeListings.keys).toBe(100);
    });

    it('should handle mixed operations correctly', () => {
      for (let i = 0; i < 50; i++) {
        cacheManager.set('soldComps', `comp-${i}`, { price: 450000 });
      }

      for (let i = 0; i < 25; i++) {
        cacheManager.get('soldComps', `comp-${i}`);
      }

      for (let i = 25; i < 50; i++) {
        cacheManager.del('soldComps', `comp-${i}`);
      }

      const stats = cacheManager.getStats();
      expect(stats.soldComps.hits).toBe(25);
      expect(stats.soldComps.keys).toBe(25);
    });
  });
});
