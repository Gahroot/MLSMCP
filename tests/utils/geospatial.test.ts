import { describe, it, expect } from 'vitest';
import {
  haversineDistance,
  isPointInPolygon,
  estimateDriveTime,
} from '../../src/utils/geospatial';
import type { Coordinate } from '../../src/types/index';

describe('geospatial utilities', () => {
  describe('haversineDistance', () => {
    it('should calculate distance between two coordinates', () => {
      const lat1 = 42.3314;
      const lon1 = -83.0458;
      const lat2 = 42.2808;
      const lon2 = -83.7430;

      const distance = haversineDistance(lat1, lon1, lat2, lon2);

      expect(distance).toBeGreaterThan(35);
      expect(distance).toBeLessThan(37);
    });

    it('should return 0 for identical coordinates', () => {
      const distance = haversineDistance(40.7128, -74.0060, 40.7128, -74.0060);
      expect(distance).toBe(0);
    });

    it('should calculate distance between NYC and LA', () => {
      const nycLat = 40.7128;
      const nycLon = -74.0060;
      const laLat = 34.0522;
      const laLon = -118.2437;

      const distance = haversineDistance(nycLat, nycLon, laLat, laLon);

      expect(distance).toBeGreaterThan(2400);
      expect(distance).toBeLessThan(2500);
    });

    it('should handle negative coordinates', () => {
      const distance = haversineDistance(-33.8688, 151.2093, -37.8136, 144.9631);
      expect(distance).toBeGreaterThan(0);
    });

    it('should handle coordinates crossing international date line', () => {
      const distance = haversineDistance(21.3099, -157.8581, 35.6762, 139.6503);
      expect(distance).toBeGreaterThan(0);
    });
  });

  describe('isPointInPolygon', () => {
    it('should return true for point inside simple square polygon', () => {
      const point: Coordinate = { latitude: 42.3, longitude: -83.0 };
      const polygon: Coordinate[] = [
        { latitude: 42.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -82.0 },
        { latitude: 42.0, longitude: -82.0 },
      ];

      expect(isPointInPolygon(point, polygon)).toBe(true);
    });

    it('should return false for point outside polygon', () => {
      const point: Coordinate = { latitude: 45.0, longitude: -85.0 };
      const polygon: Coordinate[] = [
        { latitude: 42.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -82.0 },
        { latitude: 42.0, longitude: -82.0 },
      ];

      expect(isPointInPolygon(point, polygon)).toBe(false);
    });

    it('should handle point on polygon edge', () => {
      const point: Coordinate = { latitude: 42.0, longitude: -83.0 };
      const polygon: Coordinate[] = [
        { latitude: 42.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -82.0 },
        { latitude: 42.0, longitude: -82.0 },
      ];

      const result = isPointInPolygon(point, polygon);
      expect(typeof result).toBe('boolean');
    });

    it('should handle complex irregular polygon', () => {
      const point: Coordinate = { latitude: 42.5, longitude: -83.0 };
      const polygon: Coordinate[] = [
        { latitude: 42.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -83.5 },
        { latitude: 43.5, longitude: -82.5 },
        { latitude: 42.5, longitude: -82.0 },
        { latitude: 42.0, longitude: -83.0 },
      ];

      const result = isPointInPolygon(point, polygon);
      expect(typeof result).toBe('boolean');
    });

    it('should return false for empty polygon', () => {
      const point: Coordinate = { latitude: 42.0, longitude: -83.0 };
      const polygon: Coordinate[] = [];

      expect(isPointInPolygon(point, polygon)).toBe(false);
    });

    it('should handle triangle polygon', () => {
      const point: Coordinate = { latitude: 42.3, longitude: -83.0 };
      const polygon: Coordinate[] = [
        { latitude: 42.0, longitude: -84.0 },
        { latitude: 43.0, longitude: -83.0 },
        { latitude: 42.0, longitude: -82.0 },
      ];

      expect(isPointInPolygon(point, polygon)).toBe(true);
    });
  });

  describe('estimateDriveTime', () => {
    it('should estimate drive time for short distance', () => {
      const driveTime = estimateDriveTime(5);
      expect(driveTime).toBe(10);
    });

    it('should estimate drive time for medium distance', () => {
      const driveTime = estimateDriveTime(15);
      expect(driveTime).toBe(30);
    });

    it('should estimate drive time for long distance', () => {
      const driveTime = estimateDriveTime(60);
      expect(driveTime).toBe(120);
    });

    it('should handle zero distance', () => {
      const driveTime = estimateDriveTime(0);
      expect(driveTime).toBe(0);
    });

    it('should handle fractional distances', () => {
      const driveTime = estimateDriveTime(2.5);
      expect(driveTime).toBe(5);
    });

    it('should round to nearest minute', () => {
      const driveTime = estimateDriveTime(7.3);
      expect(driveTime).toBe(15);
    });
  });
});
