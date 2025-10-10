/**
 * Tests for Search & Listing Tools
 * Validates tool schemas, handlers, and type safety
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  SearchListingsInputSchema,
  GetListingDetailsInputSchema,
  GetListingPhotosInputSchema,
  GetOpenHousesInputSchema,
  GetPriceHistoryInputSchema,
} from '../../src/tools/search-listing/index.js';

describe('Search & Listing Tool Schemas', () => {
  describe('SearchListingsInputSchema', () => {
    it('should validate valid search input', () => {
      const validInput = {
        location: 'Ann Arbor, MI',
        minPrice: 200000,
        maxPrice: 500000,
        beds: 3,
        baths: 2,
        propertyType: 'Single Family' as const,
        status: 'Active' as const,
      };

      const result = SearchListingsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should validate minimal search input', () => {
      const validInput = {
        location: 'Detroit, MI',
      };

      const result = SearchListingsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject empty location', () => {
      const invalidInput = {
        location: '',
      };

      const result = SearchListingsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('Location is required');
      }
    });

    it('should reject invalid property type', () => {
      const invalidInput = {
        location: 'Ann Arbor, MI',
        propertyType: 'InvalidType',
      };

      const result = SearchListingsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject negative price', () => {
      const invalidInput = {
        location: 'Ann Arbor, MI',
        minPrice: -100,
      };

      const result = SearchListingsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('GetListingDetailsInputSchema', () => {
    it('should validate valid listing URL', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
        bypassCache: false,
      };

      const result = GetListingDetailsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should default bypassCache to false', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
      };

      const result = GetListingDetailsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.bypassCache).toBe(false);
      }
    });

    it('should reject invalid URL', () => {
      const invalidInput = {
        listingUrl: 'not-a-url',
      };

      const result = GetListingDetailsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('Valid listing URL is required');
      }
    });
  });

  describe('GetListingPhotosInputSchema', () => {
    it('should validate valid photo request', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
      };

      const result = GetListingPhotosInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should accept bypassCache option', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
        bypassCache: true,
      };

      const result = GetListingPhotosInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.bypassCache).toBe(true);
      }
    });
  });

  describe('GetOpenHousesInputSchema', () => {
    it('should validate valid open house request', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
      };

      const result = GetOpenHousesInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject invalid URL', () => {
      const invalidInput = {
        listingUrl: 'invalid',
      };

      const result = GetOpenHousesInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('GetPriceHistoryInputSchema', () => {
    it('should validate valid price history request', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
      };

      const result = GetPriceHistoryInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should default bypassCache to false', () => {
      const validInput = {
        listingUrl: 'https://example.com/listing/12345',
      };

      const result = GetPriceHistoryInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.bypassCache).toBe(false);
      }
    });
  });
});

describe('Tool Type Exports', () => {
  it('should export all required schemas', () => {
    expect(SearchListingsInputSchema).toBeDefined();
    expect(GetListingDetailsInputSchema).toBeDefined();
    expect(GetListingPhotosInputSchema).toBeDefined();
    expect(GetOpenHousesInputSchema).toBeDefined();
    expect(GetPriceHistoryInputSchema).toBeDefined();
  });

  it('should have correct Zod schema types', () => {
    expect(SearchListingsInputSchema).toBeInstanceOf(z.ZodObject);
    expect(GetListingDetailsInputSchema).toBeInstanceOf(z.ZodObject);
    expect(GetListingPhotosInputSchema).toBeInstanceOf(z.ZodObject);
    expect(GetOpenHousesInputSchema).toBeInstanceOf(z.ZodObject);
    expect(GetPriceHistoryInputSchema).toBeInstanceOf(z.ZodObject);
  });
});
