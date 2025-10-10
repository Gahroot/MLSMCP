/**
 * Broker Pool Manager Tests
 * Zero tolerance for edge cases
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BrokerPoolManager, type BrokerSource } from '../src/scrapers/broker-pool';
import { promises as fs } from 'fs';

const TEST_CONFIG_PATH = '/tmp/test-broker-sources.json';

const createTestConfig = (brokers: Partial<BrokerSource>[]): string => {
  return JSON.stringify({ brokers }, null, 2);
};

const mockBrokers: BrokerSource[] = [
  {
    id: 'test-1',
    url: 'https://test1.com',
    market: 'test-market',
    idxPlatform: 'idx-broker',
    weight: 9,
    lastUsed: 0,
    failureCount: 0,
    status: 'active'
  },
  {
    id: 'test-2',
    url: 'https://test2.com',
    market: 'test-market',
    idxPlatform: 'showcase-idx',
    weight: 7,
    lastUsed: 0,
    failureCount: 0,
    status: 'active'
  },
  {
    id: 'test-3',
    url: 'https://test3.com',
    market: 'test-market',
    idxPlatform: 'diverse-solutions',
    weight: 5,
    lastUsed: 0,
    failureCount: 0,
    status: 'active'
  },
  {
    id: 'other-market-1',
    url: 'https://other1.com',
    market: 'other-market',
    idxPlatform: 'custom',
    weight: 8,
    lastUsed: 0,
    failureCount: 0,
    status: 'active'
  }
];

describe('BrokerPoolManager', () => {
  let manager: BrokerPoolManager;

  beforeEach(async () => {
    // Create fresh config file for each test
    await fs.writeFile(TEST_CONFIG_PATH, createTestConfig(mockBrokers));
    manager = new BrokerPoolManager(TEST_CONFIG_PATH);
  });

  describe('loadBrokers', () => {
    it('should load brokers from config file', async () => {
      await manager.loadBrokers();
      const allBrokers = manager.getAllBrokers();
      expect(allBrokers).toHaveLength(4);
    });

    it('should throw error if config file does not exist', async () => {
      const badManager = new BrokerPoolManager('/nonexistent/path.json');
      await expect(badManager.loadBrokers()).rejects.toThrow('Failed to load broker configuration');
    });

    it('should throw error if config is invalid JSON', async () => {
      await fs.writeFile(TEST_CONFIG_PATH, 'invalid json{{{');
      await expect(manager.loadBrokers()).rejects.toThrow('Failed to load broker configuration');
    });

    it('should throw error if brokers array is missing', async () => {
      await fs.writeFile(TEST_CONFIG_PATH, JSON.stringify({ wrong: 'structure' }));
      await expect(manager.loadBrokers()).rejects.toThrow('missing or invalid brokers array');
    });

    it('should throw error if broker missing required field', async () => {
      const invalidBroker = { id: 'test', url: 'https://test.com' }; // missing market, platform, weight
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([invalidBroker]));
      await expect(manager.loadBrokers()).rejects.toThrow('missing required field');
    });

    it('should throw error if weight is out of range', async () => {
      const invalidBroker = { ...mockBrokers[0], weight: 11 };
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([invalidBroker]));
      await expect(manager.loadBrokers()).rejects.toThrow('Invalid weight');
    });

    it('should throw error if weight is below minimum', async () => {
      const invalidBroker = { ...mockBrokers[0], weight: 0 };
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([invalidBroker]));
      await expect(manager.loadBrokers()).rejects.toThrow('Invalid weight');
    });

    it('should throw error if idxPlatform is invalid', async () => {
      const invalidBroker = { ...mockBrokers[0], idxPlatform: 'invalid-platform' as any };
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([invalidBroker]));
      await expect(manager.loadBrokers()).rejects.toThrow('Invalid idxPlatform');
    });

    it('should set defaults for optional fields', async () => {
      const minimalBroker = {
        id: 'minimal',
        url: 'https://minimal.com',
        market: 'test',
        idxPlatform: 'idx-broker' as const,
        weight: 5
      };
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([minimalBroker]));
      await manager.loadBrokers();

      const broker = manager.getBrokerStatus('minimal');
      expect(broker.lastUsed).toBe(0);
      expect(broker.failureCount).toBe(0);
      expect(broker.status).toBe('active');
    });
  });

  describe('selectBrokersForQuery', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should select requested number of brokers', () => {
      const selected = manager.selectBrokersForQuery('test-market', 2);
      expect(selected).toHaveLength(2);
    });

    it('should only select brokers from specified market', () => {
      const selected = manager.selectBrokersForQuery('test-market', 3);
      expect(selected.every(b => b.market === 'test-market')).toBe(true);
    });

    it('should throw error if market is empty', () => {
      expect(() => manager.selectBrokersForQuery('', 2)).toThrow('Market parameter is required');
    });

    it('should throw error if count is invalid', () => {
      expect(() => manager.selectBrokersForQuery('test-market', 1 as any)).toThrow('Count must be 2 or 3');
      expect(() => manager.selectBrokersForQuery('test-market', 4 as any)).toThrow('Count must be 2 or 3');
    });

    it('should throw error if no eligible brokers available', () => {
      expect(() => manager.selectBrokersForQuery('nonexistent-market', 2)).toThrow('No eligible brokers available');
    });

    it('should throw error if insufficient brokers available', () => {
      expect(() => manager.selectBrokersForQuery('other-market', 2)).toThrow('Insufficient brokers');
    });

    it('should filter out recently used brokers', () => {
      const now = Date.now();
      manager.recordSuccess('test-1'); // Sets lastUsed to now

      const selected = manager.selectBrokersForQuery('test-market', 2);
      expect(selected.every(b => b.id !== 'test-1')).toBe(true);
    });

    it('should filter out throttled brokers', () => {
      manager.setBrokerStatus('test-1', 'throttled');

      const selected = manager.selectBrokersForQuery('test-market', 2);
      expect(selected.every(b => b.id !== 'test-1')).toBe(true);
    });

    it('should filter out failed brokers', () => {
      manager.setBrokerStatus('test-1', 'failed');

      const selected = manager.selectBrokersForQuery('test-market', 2);
      expect(selected.every(b => b.id !== 'test-1')).toBe(true);
    });

    it('should return unique brokers (no duplicates)', () => {
      const selected = manager.selectBrokersForQuery('test-market', 3);
      const ids = selected.map(b => b.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(3);
    });

    it('should respect weights in selection (higher weight = higher probability)', () => {
      // Statistical test: run selection many times
      const iterations = 1000;
      const counts: Record<string, number> = {};

      for (let i = 0; i < iterations; i++) {
        // Reset lastUsed to make all eligible
        for (const broker of mockBrokers.filter(b => b.market === 'test-market')) {
          const b = manager.getBrokerStatus(broker.id);
          manager.recordSuccess(broker.id);
          // Manually reset lastUsed to 0 for test
          const brokerObj = (manager as any).brokers.get(broker.id);
          brokerObj.lastUsed = 0;
        }

        const selected = manager.selectBrokersForQuery('test-market', 2);
        for (const broker of selected) {
          counts[broker.id] = (counts[broker.id] || 0) + 1;
        }
      }

      // test-1 (weight 9) should be selected more than test-3 (weight 5)
      expect(counts['test-1'] ?? 0).toBeGreaterThan(counts['test-3'] ?? 0);
    });
  });

  describe('recordSuccess', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should reset failure count', () => {
      manager.recordFailure('test-1');
      manager.recordFailure('test-1');
      expect(manager.getBrokerStatus('test-1').failureCount).toBe(2);

      manager.recordSuccess('test-1');
      expect(manager.getBrokerStatus('test-1').failureCount).toBe(0);
    });

    it('should update lastUsed timestamp', () => {
      const before = Date.now();
      manager.recordSuccess('test-1');
      const after = Date.now();

      const broker = manager.getBrokerStatus('test-1');
      expect(broker.lastUsed).toBeGreaterThanOrEqual(before);
      expect(broker.lastUsed).toBeLessThanOrEqual(after);
    });

    it('should restore throttled broker to active', () => {
      manager.setBrokerStatus('test-1', 'throttled');
      manager.recordSuccess('test-1');
      expect(manager.getBrokerStatus('test-1').status).toBe('active');
    });

    it('should throw error if broker not found', () => {
      expect(() => manager.recordSuccess('nonexistent')).toThrow('Broker not found');
    });
  });

  describe('recordFailure', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should increment failure count', () => {
      manager.recordFailure('test-1');
      expect(manager.getBrokerStatus('test-1').failureCount).toBe(1);

      manager.recordFailure('test-1');
      expect(manager.getBrokerStatus('test-1').failureCount).toBe(2);
    });

    it('should update lastUsed timestamp', () => {
      const before = Date.now();
      manager.recordFailure('test-1');
      const after = Date.now();

      const broker = manager.getBrokerStatus('test-1');
      expect(broker.lastUsed).toBeGreaterThanOrEqual(before);
      expect(broker.lastUsed).toBeLessThanOrEqual(after);
    });

    it('should throttle broker after failure threshold', () => {
      manager.recordFailure('test-1');
      manager.recordFailure('test-1');
      expect(manager.getBrokerStatus('test-1').status).toBe('active');

      manager.recordFailure('test-1'); // 3rd failure
      expect(manager.getBrokerStatus('test-1').status).toBe('throttled');
    });

    it('should throw error if broker not found', () => {
      expect(() => manager.recordFailure('nonexistent')).toThrow('Broker not found');
    });
  });

  describe('updateBrokerHealth', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should mark broker as active when healthy', () => {
      manager.setBrokerStatus('test-1', 'failed');
      manager.updateBrokerHealth('test-1', true);
      expect(manager.getBrokerStatus('test-1').status).toBe('active');
    });

    it('should reset failure count when healthy', () => {
      manager.recordFailure('test-1');
      manager.recordFailure('test-1');
      manager.updateBrokerHealth('test-1', true);
      expect(manager.getBrokerStatus('test-1').failureCount).toBe(0);
    });

    it('should mark broker as failed when unhealthy', () => {
      manager.updateBrokerHealth('test-1', false);
      expect(manager.getBrokerStatus('test-1').status).toBe('failed');
    });

    it('should throw error if broker not found', () => {
      expect(() => manager.updateBrokerHealth('nonexistent', true)).toThrow('Broker not found');
    });
  });

  describe('getBrokerStatus', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should return broker status', () => {
      const broker = manager.getBrokerStatus('test-1');
      expect(broker.id).toBe('test-1');
      expect(broker.status).toBe('active');
    });

    it('should return a copy (not reference)', () => {
      const broker1 = manager.getBrokerStatus('test-1');
      const broker2 = manager.getBrokerStatus('test-1');
      expect(broker1).not.toBe(broker2);
    });

    it('should throw error if broker not found', () => {
      expect(() => manager.getBrokerStatus('nonexistent')).toThrow('Broker not found');
    });
  });

  describe('getBrokersByMarket', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should return all brokers for market', () => {
      const brokers = manager.getBrokersByMarket('test-market');
      expect(brokers).toHaveLength(3);
      expect(brokers.every(b => b.market === 'test-market')).toBe(true);
    });

    it('should return empty array for nonexistent market', () => {
      const brokers = manager.getBrokersByMarket('nonexistent');
      expect(brokers).toHaveLength(0);
    });

    it('should return copies (not references)', () => {
      const brokers1 = manager.getBrokersByMarket('test-market');
      const brokers2 = manager.getBrokersByMarket('test-market');
      expect(brokers1[0]).not.toBe(brokers2[0]);
    });
  });

  describe('getAllBrokers', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should return all brokers', () => {
      const brokers = manager.getAllBrokers();
      expect(brokers).toHaveLength(4);
    });

    it('should return copies (not references)', () => {
      const brokers1 = manager.getAllBrokers();
      const brokers2 = manager.getAllBrokers();
      expect(brokers1[0]).not.toBe(brokers2[0]);
    });
  });

  describe('setBrokerStatus', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should update broker status', () => {
      manager.setBrokerStatus('test-1', 'throttled');
      expect(manager.getBrokerStatus('test-1').status).toBe('throttled');
    });

    it('should throw error if broker not found', () => {
      expect(() => manager.setBrokerStatus('nonexistent', 'active')).toThrow('Broker not found');
    });
  });

  describe('resetBrokerFailures', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should reset failure count', () => {
      manager.recordFailure('test-1');
      manager.recordFailure('test-1');
      manager.resetBrokerFailures('test-1');
      expect(manager.getBrokerStatus('test-1').failureCount).toBe(0);
    });

    it('should restore throttled broker to active', () => {
      manager.setBrokerStatus('test-1', 'throttled');
      manager.resetBrokerFailures('test-1');
      expect(manager.getBrokerStatus('test-1').status).toBe('active');
    });

    it('should not change failed broker status', () => {
      manager.setBrokerStatus('test-1', 'failed');
      manager.resetBrokerFailures('test-1');
      expect(manager.getBrokerStatus('test-1').status).toBe('failed');
    });

    it('should throw error if broker not found', () => {
      expect(() => manager.resetBrokerFailures('nonexistent')).toThrow('Broker not found');
    });
  });

  describe('Edge Cases', () => {
    beforeEach(async () => {
      await manager.loadBrokers();
    });

    it('should handle all brokers being recently used', () => {
      // Mark all test-market brokers as recently used
      manager.recordSuccess('test-1');
      manager.recordSuccess('test-2');
      manager.recordSuccess('test-3');

      expect(() => manager.selectBrokersForQuery('test-market', 2)).toThrow('No eligible brokers available');
    });

    it('should handle all brokers being throttled', () => {
      manager.setBrokerStatus('test-1', 'throttled');
      manager.setBrokerStatus('test-2', 'throttled');
      manager.setBrokerStatus('test-3', 'throttled');

      expect(() => manager.selectBrokersForQuery('test-market', 2)).toThrow('No eligible brokers available');
    });

    it('should handle minimum weight (1)', async () => {
      const minWeightBroker = { ...mockBrokers[0], id: 'min-weight', weight: 1 };
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([minWeightBroker]));
      await manager.loadBrokers();

      const broker = manager.getBrokerStatus('min-weight');
      expect(broker.weight).toBe(1);
    });

    it('should handle maximum weight (10)', async () => {
      const maxWeightBroker = { ...mockBrokers[0], id: 'max-weight', weight: 10 };
      await fs.writeFile(TEST_CONFIG_PATH, createTestConfig([maxWeightBroker]));
      await manager.loadBrokers();

      const broker = manager.getBrokerStatus('max-weight');
      expect(broker.weight).toBe(10);
    });
  });
});
