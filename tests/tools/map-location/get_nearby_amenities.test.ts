/**
 * Tests for Get Nearby Amenities Tool
 * Comprehensive test coverage with strict type checking
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getNearbyAmenities, type GetNearbyAmenitiesInput } from '../../../src/tools/map-location/get_nearby_amenities.js';
import type { CacheManager } from '../../../src/cache/cache-manager.js';
import type { GreatSchoolsClient } from '../../../src/integrations/greatschools.js';
import type { WalkScoreClient } from '../../../src/integrations/walkscore.js';

describe('getNearbyAmenities', () => {
  let mockCache: CacheManager;
  let mockGreatSchools: GreatSchoolsClient;
  let mockWalkScore: WalkScoreClient;

  beforeEach(() => {
    mockCache = {
      get: vi.fn().mockReturnValue(undefined),
      set: vi.fn(),
    } as unknown as CacheManager;

    mockGreatSchools = {
      isEnabled: vi.fn().mockReturnValue(true),
      getSchoolInfo: vi.fn().mockResolvedValue({
        elementary: [
          {
            id: '1',
            name: 'Test Elementary',
            rating: 8,
            gradeRange: 'K-5',
            type: 'public' as const,
            enrollment: 400,
          },
        ],
        middle: [],
        high: [],
        averageRating: 8,
        totalSchools: 1,
      }),
    } as unknown as GreatSchoolsClient;

    mockWalkScore = {
      isEnabled: vi.fn().mockReturnValue(true),
      getAllScores: vi.fn().mockResolvedValue({
        walkScore: 85,
        transitScore: 70,
        bikeScore: 65,
        walkDescription: 'Very Walkable',
        transitDescription: 'Excellent Transit',
        bikeDescription: 'Very Bikeable',
      }),
    } as unknown as WalkScoreClient;
  });

  it('should fetch nearby amenities successfully', async () => {
    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St, Birmingham, MI',
      radiusMiles: 5,
      includeWalkScore: true,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(result).toBeDefined();
    expect(result.location.latitude).toBe(42.5478);
    expect(result.location.longitude).toBe(-83.2139);
    expect(result.amenities.schools.length).toBeGreaterThan(0);
    expect(result.walkability).toBeDefined();
    expect(result.walkability?.walkScore).toBe(85);
    expect(result.cached).toBe(false);
  });

  it('should return cached results when available', async () => {
    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St, Birmingham, MI',
      radiusMiles: 5,
      includeWalkScore: false,
    };

    const cachedResult = {
      location: { latitude: 42.5478, longitude: -83.2139 },
      amenities: {
        schools: [],
        grocery: [],
        parks: [],
        transit: [],
        hospitals: [],
        restaurants: [],
      },
      totalAmenities: 0,
      searchRadius: 5,
      executionTimeMs: 100,
      cached: true,
    };

    mockCache.get = vi.fn().mockReturnValue(cachedResult);

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(result.cached).toBe(true);
    expect(mockGreatSchools.getSchoolInfo).not.toHaveBeenCalled();
  });

  it('should validate input coordinates within valid range', async () => {
    const invalidInput = {
      latitude: 100, // Invalid - exceeds 90
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
    };

    await expect(
      getNearbyAmenities(invalidInput as GetNearbyAmenitiesInput, mockCache, mockGreatSchools, mockWalkScore)
    ).rejects.toThrow();
  });

  it('should enforce maximum radius of 10 miles', async () => {
    const invalidInput: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 15, // Exceeds max
      includeWalkScore: false,
    };

    await expect(
      getNearbyAmenities(invalidInput, mockCache, mockGreatSchools, mockWalkScore)
    ).rejects.toThrow();
  });

  it('should handle disabled GreatSchools client gracefully', async () => {
    mockGreatSchools.isEnabled = vi.fn().mockReturnValue(false);

    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      includeWalkScore: false,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(result.amenities.schools.length).toBe(0);
    expect(mockGreatSchools.getSchoolInfo).not.toHaveBeenCalled();
  });

  it('should handle disabled WalkScore client gracefully', async () => {
    mockWalkScore.isEnabled = vi.fn().mockReturnValue(false);

    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      includeWalkScore: true,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(result.walkability).toBeUndefined();
    expect(mockWalkScore.getAllScores).not.toHaveBeenCalled();
  });

  it('should filter amenities by requested types', async () => {
    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      amenityTypes: ['school'],
      includeWalkScore: false,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(mockGreatSchools.getSchoolInfo).toHaveBeenCalled();
    expect(mockWalkScore.getAllScores).not.toHaveBeenCalled();
  });

  it('should set correct cache TTL (24 hours)', async () => {
    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      includeWalkScore: false,
    };

    await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(mockCache.set).toHaveBeenCalledWith(
      'amenities',
      expect.any(String),
      expect.any(Object),
      86400 // 24 hours in seconds
    );
  });

  it('should calculate total amenities correctly', async () => {
    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      includeWalkScore: false,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    const expectedTotal =
      result.amenities.schools.length +
      result.amenities.grocery.length +
      result.amenities.parks.length +
      result.amenities.transit.length +
      result.amenities.hospitals.length +
      result.amenities.restaurants.length;

    expect(result.totalAmenities).toBe(expectedTotal);
  });

  it('should continue execution when GreatSchools API fails', async () => {
    mockGreatSchools.getSchoolInfo = vi.fn().mockRejectedValue(new Error('API Error'));

    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      includeWalkScore: false,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(result).toBeDefined();
    expect(result.amenities.schools.length).toBe(0);
  });

  it('should continue execution when WalkScore API fails', async () => {
    mockWalkScore.getAllScores = vi.fn().mockRejectedValue(new Error('API Error'));

    const input: GetNearbyAmenitiesInput = {
      latitude: 42.5478,
      longitude: -83.2139,
      address: '123 Main St',
      radiusMiles: 5,
      includeWalkScore: true,
    };

    const result = await getNearbyAmenities(input, mockCache, mockGreatSchools, mockWalkScore);

    expect(result).toBeDefined();
    expect(result.walkability).toBeUndefined();
  });
});
