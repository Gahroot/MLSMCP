import { describe, it, expect, beforeEach } from 'vitest';
import { DeduplicationTracker } from '../../src/utils/deduplication';

describe('DeduplicationTracker', () => {
  let tracker: DeduplicationTracker;

  beforeEach(() => {
    tracker = new DeduplicationTracker();
  });

  describe('hasSeen and markAsSeen', () => {
    it('should return false for unseen MLS number', () => {
      expect(tracker.hasSeen('MLS123')).toBe(false);
    });

    it('should return true after marking MLS as seen', () => {
      tracker.markAsSeen('MLS123');
      expect(tracker.hasSeen('MLS123')).toBe(true);
    });

    it('should track URL separately', () => {
      const url = 'https://broker.com/listing/123';

      tracker.markAsSeen('MLS123', url);

      expect(tracker.hasSeen('MLS123')).toBe(true);
      expect(tracker.hasSeen('MLS456', url)).toBe(true);
    });

    it('should return true if either MLS or URL has been seen', () => {
      tracker.markAsSeen('MLS123');

      expect(tracker.hasSeen('MLS123', 'https://different-url.com')).toBe(true);
    });

    it('should handle MLS without URL', () => {
      tracker.markAsSeen('MLS123');
      expect(tracker.hasSeen('MLS123')).toBe(true);
    });

    it('should track multiple MLS numbers', () => {
      tracker.markAsSeen('MLS1');
      tracker.markAsSeen('MLS2');
      tracker.markAsSeen('MLS3');

      expect(tracker.hasSeen('MLS1')).toBe(true);
      expect(tracker.hasSeen('MLS2')).toBe(true);
      expect(tracker.hasSeen('MLS3')).toBe(true);
      expect(tracker.hasSeen('MLS4')).toBe(false);
    });

    it('should track multiple URLs', () => {
      tracker.markAsSeen('MLS1', 'https://broker1.com/1');
      tracker.markAsSeen('MLS2', 'https://broker1.com/2');

      expect(tracker.hasSeen('MLS999', 'https://broker1.com/1')).toBe(true);
      expect(tracker.hasSeen('MLS999', 'https://broker1.com/2')).toBe(true);
      expect(tracker.hasSeen('MLS999', 'https://broker1.com/3')).toBe(false);
    });
  });

  describe('getStats', () => {
    it('should return zero counts for new tracker', () => {
      const stats = tracker.getStats();

      expect(stats.mlsCount).toBe(0);
      expect(stats.urlCount).toBe(0);
    });

    it('should track MLS count', () => {
      tracker.markAsSeen('MLS1');
      tracker.markAsSeen('MLS2');
      tracker.markAsSeen('MLS3');

      const stats = tracker.getStats();
      expect(stats.mlsCount).toBe(3);
    });

    it('should track URL count', () => {
      tracker.markAsSeen('MLS1', 'https://broker.com/1');
      tracker.markAsSeen('MLS2', 'https://broker.com/2');

      const stats = tracker.getStats();
      expect(stats.urlCount).toBe(2);
    });

    it('should not double count same MLS', () => {
      tracker.markAsSeen('MLS123');
      tracker.markAsSeen('MLS123');
      tracker.markAsSeen('MLS123');

      const stats = tracker.getStats();
      expect(stats.mlsCount).toBe(1);
    });

    it('should track mixed MLS and URLs', () => {
      tracker.markAsSeen('MLS1', 'https://broker.com/1');
      tracker.markAsSeen('MLS2');
      tracker.markAsSeen('MLS3', 'https://broker.com/3');

      const stats = tracker.getStats();
      expect(stats.mlsCount).toBe(3);
      expect(stats.urlCount).toBe(2);
    });
  });

  describe('clear', () => {
    it('should clear all tracked data', () => {
      tracker.markAsSeen('MLS1', 'https://broker.com/1');
      tracker.markAsSeen('MLS2', 'https://broker.com/2');
      tracker.markAddressAsSeen('123 Main St', 'Detroit', 'MI', 'MLS1');

      tracker.clear();

      expect(tracker.hasSeen('MLS1')).toBe(false);
      expect(tracker.hasSeen('MLS2')).toBe(false);
      expect(tracker.hasSeenAddress('123 Main St', 'Detroit', 'MI')).toBe(false);

      const stats = tracker.getStats();
      expect(stats.mlsCount).toBe(0);
      expect(stats.urlCount).toBe(0);
    });

    it('should allow re-tracking after clear', () => {
      tracker.markAsSeen('MLS123');
      tracker.clear();

      expect(tracker.hasSeen('MLS123')).toBe(false);

      tracker.markAsSeen('MLS123');
      expect(tracker.hasSeen('MLS123')).toBe(true);
    });
  });

  describe('address deduplication', () => {
    it('should return false for unseen address', () => {
      expect(tracker.hasSeenAddress('123 Main St', 'Detroit', 'MI')).toBe(false);
    });

    it('should return true after marking address as seen', () => {
      tracker.markAddressAsSeen('123 Main St', 'Detroit', 'MI', 'MLS123');
      expect(tracker.hasSeenAddress('123 Main St', 'Detroit', 'MI')).toBe(true);
    });

    it('should normalize street suffixes', () => {
      tracker.markAddressAsSeen('123 Main Street', 'Detroit', 'MI', 'MLS123');

      expect(tracker.hasSeenAddress('123 Main St', 'Detroit', 'MI')).toBe(true);
      expect(tracker.hasSeenAddress('123 Main', 'Detroit', 'MI')).toBe(true);
    });

    it('should normalize case', () => {
      tracker.markAddressAsSeen('123 Main Street', 'Detroit', 'MI', 'MLS123');

      expect(tracker.hasSeenAddress('123 MAIN STREET', 'DETROIT', 'MI')).toBe(true);
      expect(tracker.hasSeenAddress('123 main street', 'detroit', 'mi')).toBe(true);
    });

    it('should normalize Avenue abbreviations', () => {
      tracker.markAddressAsSeen('456 Park Avenue', 'Birmingham', 'MI', 'MLS456');

      expect(tracker.hasSeenAddress('456 Park Ave', 'Birmingham', 'MI')).toBe(true);
    });

    it('should normalize Road abbreviations', () => {
      tracker.markAddressAsSeen('789 Maple Road', 'Troy', 'MI', 'MLS789');

      expect(tracker.hasSeenAddress('789 Maple Rd', 'Troy', 'MI')).toBe(true);
    });

    it('should not match different addresses in same city', () => {
      tracker.markAddressAsSeen('123 Main St', 'Detroit', 'MI', 'MLS123');

      expect(tracker.hasSeenAddress('456 Main St', 'Detroit', 'MI')).toBe(false);
    });

    it('should not match same street in different cities', () => {
      tracker.markAddressAsSeen('123 Main St', 'Detroit', 'MI', 'MLS123');

      expect(tracker.hasSeenAddress('123 Main St', 'Birmingham', 'MI')).toBe(false);
    });
  });

  describe('getMlsForAddress', () => {
    it('should return undefined for unseen address', () => {
      const mls = tracker.getMlsForAddress('123 Main St', 'Detroit', 'MI');
      expect(mls).toBeUndefined();
    });

    it('should return MLS for seen address', () => {
      tracker.markAddressAsSeen('123 Main St', 'Detroit', 'MI', 'MLS123');

      const mls = tracker.getMlsForAddress('123 Main St', 'Detroit', 'MI');
      expect(mls).toBe('MLS123');
    });

    it('should return MLS for normalized address', () => {
      tracker.markAddressAsSeen('123 Main Street', 'Detroit', 'MI', 'MLS123');

      const mls = tracker.getMlsForAddress('123 Main St', 'Detroit', 'MI');
      expect(mls).toBe('MLS123');
    });

    it('should return correct MLS for multiple addresses', () => {
      tracker.markAddressAsSeen('123 Main St', 'Detroit', 'MI', 'MLS1');
      tracker.markAddressAsSeen('456 Oak Ave', 'Detroit', 'MI', 'MLS2');

      expect(tracker.getMlsForAddress('123 Main St', 'Detroit', 'MI')).toBe('MLS1');
      expect(tracker.getMlsForAddress('456 Oak Ave', 'Detroit', 'MI')).toBe('MLS2');
    });
  });
});
