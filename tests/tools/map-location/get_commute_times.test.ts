/**
 * Tests for Get Commute Times Tool
 * Comprehensive test coverage with strict type checking
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getCommuteTimes,
  createDestination,
  validateDestinations,
  categorizeCommuteTime,
  getCommuteStatistics,
  type GetCommuteTimesInput,
  type Destination,
} from '../../../src/tools/map-location/get_commute_times.js';
import type { CacheManager } from '../../../src/cache/cache-manager.js';

describe('getCommuteTimes', () => {
  let mockCache: CacheManager;

  beforeEach(() => {
    mockCache = {
      get: vi.fn().mockReturnValue(undefined),
      set: vi.fn(),
    } as unknown as CacheManager;
  });

  it('should calculate commute times for multiple destinations', async () => {
    const input: GetCommuteTimesInput = {
      origin: {
        latitude: 42.5478,
        longitude: -83.2139,
        address: '123 Main St, Birmingham, MI',
      },
      destinations: [
        {
          name: 'Office',
          latitude: 42.3314,
          longitude: -83.0458,
          address: 'Downtown Detroit',
        },
        {
          name: 'School',
          latitude: 42.5533,
          longitude: -83.2244,
        },
      ],
      transportMode: 'drive',
    };

    const result = await getCommuteTimes(input, mockCache);

    expect(result).toBeDefined();
    expect(result.commutes.length).toBe(2);
    expect(result.totalDestinations).toBe(2);
    expect(result.transportMode).toBe('drive');
    expect(result.estimationMethod).toBe('haversine');
    expect(result.cached).toBe(false);
  });

  it('should sort commutes by time (shortest first)', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [
        { name: 'Far Away', latitude: 43.0, longitude: -84.0 },
        { name: 'Nearby', latitude: 42.55, longitude: -83.22 },
      ],
      transportMode: 'drive',
    };

    const result = await getCommuteTimes(input, mockCache);

    expect(result.commutes[0]?.destination).toBe('Nearby');
    expect(result.commutes[0]?.driveTime).toBeLessThan(result.commutes[1]?.driveTime ?? 0);
  });

  it('should calculate different times for different transport modes', async () => {
    const baseInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.6, longitude: -83.3 }],
    };

    const driveResult = await getCommuteTimes(
      { ...baseInput, transportMode: 'drive' },
      mockCache
    );
    const walkResult = await getCommuteTimes(
      { ...baseInput, transportMode: 'walk' },
      mockCache
    );

    expect(walkResult.commutes[0]?.driveTime).toBeGreaterThan(driveResult.commutes[0]?.driveTime ?? 0);
  });

  it('should return cached results when available', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.6, longitude: -83.3 }],
      transportMode: 'drive',
    };

    const cachedResult = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      commutes: [],
      totalDestinations: 0,
      averageCommuteTime: 0,
      transportMode: 'drive' as const,
      executionTimeMs: 100,
      cached: true,
      estimationMethod: 'haversine' as const,
    };

    mockCache.get = vi.fn().mockReturnValue(cachedResult);

    const result = await getCommuteTimes(input, mockCache);

    expect(result.cached).toBe(true);
  });

  it('should validate origin coordinates', async () => {
    const invalidInput = {
      origin: { latitude: 100, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.6, longitude: -83.3 }],
      transportMode: 'drive' as const,
    };

    await expect(getCommuteTimes(invalidInput, mockCache)).rejects.toThrow();
  });

  it('should validate destination coordinates', async () => {
    const invalidInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.6, longitude: 200 }],
      transportMode: 'drive' as const,
    };

    await expect(getCommuteTimes(invalidInput, mockCache)).rejects.toThrow();
  });

  it('should require at least one destination', async () => {
    const invalidInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [],
      transportMode: 'drive' as const,
    };

    await expect(getCommuteTimes(invalidInput, mockCache)).rejects.toThrow();
  });

  it('should enforce maximum of 10 destinations', async () => {
    const destinations = Array.from({ length: 11 }, (_, i) => ({
      name: `Dest ${i}`,
      latitude: 42.5 + i * 0.1,
      longitude: -83.2,
    }));

    const invalidInput: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations,
      transportMode: 'drive',
    };

    await expect(getCommuteTimes(invalidInput, mockCache)).rejects.toThrow();
  });

  it('should calculate average commute time correctly', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [
        { name: 'Dest1', latitude: 42.55, longitude: -83.22 },
        { name: 'Dest2', latitude: 42.56, longitude: -83.23 },
      ],
      transportMode: 'drive',
    };

    const result = await getCommuteTimes(input, mockCache);

    const manualAverage = Math.round(
      result.commutes.reduce((sum, c) => sum + c.driveTime, 0) / result.commutes.length
    );

    expect(result.averageCommuteTime).toBe(manualAverage);
  });

  it('should set correct cache TTL (7 days)', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.6, longitude: -83.3 }],
      transportMode: 'drive',
    };

    await getCommuteTimes(input, mockCache);

    expect(mockCache.set).toHaveBeenCalledWith(
      'commuteTimes',
      expect.any(String),
      expect.any(Object),
      604800 // 7 days in seconds
    );
  });

  it('should handle transit mode with slower average speed', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.6, longitude: -83.3 }],
      transportMode: 'transit',
    };

    const result = await getCommuteTimes(input, mockCache);

    expect(result.transportMode).toBe('transit');
    expect(result.commutes[0]?.transportMode).toBe('transit');
  });

  it('should handle bike mode', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Work', latitude: 42.55, longitude: -83.22 }],
      transportMode: 'bike',
    };

    const result = await getCommuteTimes(input, mockCache);

    expect(result.transportMode).toBe('bike');
  });

  it('should handle walk mode', async () => {
    const input: GetCommuteTimesInput = {
      origin: { latitude: 42.5478, longitude: -83.2139 },
      destinations: [{ name: 'Store', latitude: 42.548, longitude: -83.214 }],
      transportMode: 'walk',
    };

    const result = await getCommuteTimes(input, mockCache);

    expect(result.transportMode).toBe('walk');
  });
});

describe('createDestination', () => {
  it('should create valid destination', () => {
    const dest = createDestination('Work', 42.5478, -83.2139, '123 Main St');

    expect(dest.name).toBe('Work');
    expect(dest.latitude).toBe(42.5478);
    expect(dest.longitude).toBe(-83.2139);
    expect(dest.address).toBe('123 Main St');
  });

  it('should create destination without address', () => {
    const dest = createDestination('Park', 42.5478, -83.2139);

    expect(dest.name).toBe('Park');
    expect(dest.address).toBeUndefined();
  });

  it('should validate coordinates', () => {
    expect(() => createDestination('Invalid', 100, -83.2139)).toThrow();
  });

  it('should require name', () => {
    expect(() => createDestination('', 42.5478, -83.2139)).toThrow();
  });
});

describe('validateDestinations', () => {
  it('should validate array of destinations', () => {
    const destinations: Destination[] = [
      { name: 'Work', latitude: 42.5478, longitude: -83.2139 },
      { name: 'School', latitude: 42.55, longitude: -83.22 },
    ];

    const validated = validateDestinations(destinations);

    expect(validated.length).toBe(2);
  });

  it('should reject empty array', () => {
    expect(() => validateDestinations([])).toThrow();
  });

  it('should reject more than 10 destinations', () => {
    const destinations = Array.from({ length: 11 }, (_, i) => ({
      name: `Dest ${i}`,
      latitude: 42.5,
      longitude: -83.2,
    }));

    expect(() => validateDestinations(destinations)).toThrow();
  });
});

describe('categorizeCommuteTime', () => {
  it('should categorize very short commute', () => {
    expect(categorizeCommuteTime(10)).toBe('Very Short (≤15 min)');
    expect(categorizeCommuteTime(15)).toBe('Very Short (≤15 min)');
  });

  it('should categorize short commute', () => {
    expect(categorizeCommuteTime(20)).toBe('Short (15-30 min)');
    expect(categorizeCommuteTime(30)).toBe('Short (15-30 min)');
  });

  it('should categorize moderate commute', () => {
    expect(categorizeCommuteTime(35)).toBe('Moderate (30-45 min)');
    expect(categorizeCommuteTime(45)).toBe('Moderate (30-45 min)');
  });

  it('should categorize long commute', () => {
    expect(categorizeCommuteTime(50)).toBe('Long (45-60 min)');
    expect(categorizeCommuteTime(60)).toBe('Long (45-60 min)');
  });

  it('should categorize very long commute', () => {
    expect(categorizeCommuteTime(65)).toBe('Very Long (>60 min)');
    expect(categorizeCommuteTime(120)).toBe('Very Long (>60 min)');
  });
});

describe('getCommuteStatistics', () => {
  it('should calculate statistics for multiple commutes', () => {
    const commutes = [
      { driveTime: 15, destination: 'A', location: { latitude: 0, longitude: 0 }, distance: 5, transportMode: 'drive' as const, destinationAddress: '123 A St' },
      { driveTime: 30, destination: 'B', location: { latitude: 0, longitude: 0 }, distance: 10, transportMode: 'drive' as const, destinationAddress: '456 B St' },
      { driveTime: 45, destination: 'C', location: { latitude: 0, longitude: 0 }, distance: 15, transportMode: 'drive' as const, destinationAddress: '789 C St' },
    ];

    const stats = getCommuteStatistics(commutes);

    expect(stats.shortest).toBe(15);
    expect(stats.longest).toBe(45);
    expect(stats.average).toBe(30);
    expect(stats.median).toBe(30);
  });

  it('should handle even number of commutes for median', () => {
    const commutes = [
      { driveTime: 10, destination: 'A', location: { latitude: 0, longitude: 0 }, distance: 5, transportMode: 'drive' as const, destinationAddress: '10 A St' },
      { driveTime: 20, destination: 'B', location: { latitude: 0, longitude: 0 }, distance: 10, transportMode: 'drive' as const, destinationAddress: '20 B St' },
      { driveTime: 30, destination: 'C', location: { latitude: 0, longitude: 0 }, distance: 15, transportMode: 'drive' as const, destinationAddress: '30 C St' },
      { driveTime: 40, destination: 'D', location: { latitude: 0, longitude: 0 }, distance: 20, transportMode: 'drive' as const, destinationAddress: '40 D St' },
    ];

    const stats = getCommuteStatistics(commutes);

    expect(stats.median).toBe(25); // (20 + 30) / 2
  });

  it('should handle single commute', () => {
    const commutes = [
      { driveTime: 25, destination: 'A', location: { latitude: 0, longitude: 0 }, distance: 10, transportMode: 'drive' as const, destinationAddress: '25 A St' },
    ];

    const stats = getCommuteStatistics(commutes);

    expect(stats.shortest).toBe(25);
    expect(stats.longest).toBe(25);
    expect(stats.average).toBe(25);
    expect(stats.median).toBe(25);
  });

  it('should handle empty array', () => {
    const stats = getCommuteStatistics([]);

    expect(stats.shortest).toBe(0);
    expect(stats.longest).toBe(0);
    expect(stats.average).toBe(0);
    expect(stats.median).toBe(0);
  });
});
