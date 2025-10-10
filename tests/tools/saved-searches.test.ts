/**
 * Tests for Saved Searches Tools
 * Validates tool schemas, handlers, type safety, and business logic
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { randomUUID } from 'crypto';
import {
  createSavedSearch,
  CreateSavedSearchInputSchema,
  CreateSavedSearchOutputSchema,
  SearchCriteriaSchema,
  listSavedSearches,
  ListSavedSearchesInputSchema,
  ListSavedSearchesOutputSchema,
  deleteSavedSearch,
  DeleteSavedSearchInputSchema,
  DeleteSavedSearchOutputSchema,
  SearchNotFoundError,
  UnauthorizedDeletionError,
  getNewListings,
  GetNewListingsInputSchema,
  GetNewListingsOutputSchema,
  type CreateSavedSearchInput,
  type ListSavedSearchesInput,
  type DeleteSavedSearchInput,
  type GetNewListingsInput,
} from '../../src/tools/saved-searches/index.js';
import {
  writeSavedSearches,
  readSavedSearches,
} from '../../src/storage/saved-searches.js';
import type { ListingSearchResult } from '../../src/types/listing.js';

describe('Saved Searches Tool Schemas', () => {
  describe('SearchCriteriaSchema', () => {
    it('should validate complete search criteria', () => {
      const validCriteria = {
        location: 'Ann Arbor, MI',
        minPrice: 200000,
        maxPrice: 500000,
        beds: 3,
        baths: 2,
        propertyType: 'house' as const,
        status: 'active' as const,
      };

      const result = SearchCriteriaSchema.safeParse(validCriteria);
      expect(result.success).toBe(true);
    });

    it('should validate empty criteria object', () => {
      const emptyCriteria = {};

      const result = SearchCriteriaSchema.safeParse(emptyCriteria);
      expect(result.success).toBe(true);
    });

    it('should validate polygon search criteria', () => {
      const polygonCriteria = {
        polygon: [
          { latitude: 42.2808, longitude: -83.7430 },
          { latitude: 42.2908, longitude: -83.7330 },
          { latitude: 42.2708, longitude: -83.7330 },
        ],
      };

      const result = SearchCriteriaSchema.safeParse(polygonCriteria);
      expect(result.success).toBe(true);
    });

    it('should validate radius search criteria', () => {
      const radiusCriteria = {
        radius: {
          center: { latitude: 42.2808, longitude: -83.7430 },
          miles: 5,
        },
      };

      const result = SearchCriteriaSchema.safeParse(radiusCriteria);
      expect(result.success).toBe(true);
    });

    it('should reject invalid coordinates', () => {
      const invalidCriteria = {
        polygon: [
          { latitude: 200, longitude: -83.7430 }, // Invalid latitude
        ],
      };

      const result = SearchCriteriaSchema.safeParse(invalidCriteria);
      expect(result.success).toBe(false);
    });

    it('should reject negative price', () => {
      const invalidCriteria = {
        minPrice: -100,
      };

      const result = SearchCriteriaSchema.safeParse(invalidCriteria);
      expect(result.success).toBe(false);
    });

    it('should reject invalid property type', () => {
      const invalidCriteria = {
        propertyType: 'invalid-type',
      };

      const result = SearchCriteriaSchema.safeParse(invalidCriteria);
      expect(result.success).toBe(false);
    });
  });

  describe('CreateSavedSearchInputSchema', () => {
    it('should validate valid create input', () => {
      const validInput: CreateSavedSearchInput = {
        userId: 'user-123',
        name: 'My Ann Arbor Search',
        criteria: {
          location: 'Ann Arbor, MI',
          minPrice: 200000,
          maxPrice: 500000,
          beds: 3,
        },
        frequency: 'daily',
      };

      const result = CreateSavedSearchInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should validate without frequency', () => {
      const validInput = {
        userId: 'user-123',
        name: 'My Search',
        criteria: {
          location: 'Detroit, MI',
        },
      };

      const result = CreateSavedSearchInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject empty user ID', () => {
      const invalidInput = {
        userId: '',
        name: 'My Search',
        criteria: { location: 'Detroit, MI' },
      };

      const result = CreateSavedSearchInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject empty name', () => {
      const invalidInput = {
        userId: 'user-123',
        name: '',
        criteria: { location: 'Detroit, MI' },
      };

      const result = CreateSavedSearchInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject name exceeding 100 characters', () => {
      const invalidInput = {
        userId: 'user-123',
        name: 'a'.repeat(101),
        criteria: { location: 'Detroit, MI' },
      };

      const result = CreateSavedSearchInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject invalid frequency', () => {
      const invalidInput = {
        userId: 'user-123',
        name: 'My Search',
        criteria: { location: 'Detroit, MI' },
        frequency: 'monthly',
      };

      const result = CreateSavedSearchInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('ListSavedSearchesInputSchema', () => {
    it('should validate valid list input', () => {
      const validInput: ListSavedSearchesInput = {
        userId: 'user-123',
      };

      const result = ListSavedSearchesInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject empty user ID', () => {
      const invalidInput = {
        userId: '',
      };

      const result = ListSavedSearchesInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('DeleteSavedSearchInputSchema', () => {
    it('should validate valid delete input', () => {
      const validInput: DeleteSavedSearchInput = {
        userId: 'user-123',
        searchId: randomUUID(),
      };

      const result = DeleteSavedSearchInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should reject invalid UUID', () => {
      const invalidInput = {
        userId: 'user-123',
        searchId: 'not-a-uuid',
      };

      const result = DeleteSavedSearchInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject empty user ID', () => {
      const invalidInput = {
        userId: '',
        searchId: randomUUID(),
      };

      const result = DeleteSavedSearchInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });

  describe('GetNewListingsInputSchema', () => {
    it('should validate valid get new listings input', () => {
      const validInput: GetNewListingsInput = {
        userId: 'user-123',
        searchId: randomUUID(),
        sinceDate: new Date().toISOString(),
        limit: 25,
      };

      const result = GetNewListingsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
    });

    it('should default limit to 50', () => {
      const validInput = {
        userId: 'user-123',
        searchId: randomUUID(),
      };

      const result = GetNewListingsInputSchema.safeParse(validInput);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.limit).toBe(50);
      }
    });

    it('should reject limit over 100', () => {
      const invalidInput = {
        userId: 'user-123',
        searchId: randomUUID(),
        limit: 101,
      };

      const result = GetNewListingsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject negative limit', () => {
      const invalidInput = {
        userId: 'user-123',
        searchId: randomUUID(),
        limit: -5,
      };

      const result = GetNewListingsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });

    it('should reject invalid date format', () => {
      const invalidInput = {
        userId: 'user-123',
        searchId: randomUUID(),
        sinceDate: '2024-01-01', // Not ISO datetime
      };

      const result = GetNewListingsInputSchema.safeParse(invalidInput);
      expect(result.success).toBe(false);
    });
  });
});

describe('Saved Searches Tool Handlers', () => {
  beforeEach(async () => {
    await writeSavedSearches([]);
  });

  describe('createSavedSearch', () => {
    it('should create a saved search successfully', async () => {
      const input: CreateSavedSearchInput = {
        userId: 'user-123',
        name: 'My Ann Arbor Search',
        criteria: {
          location: 'Ann Arbor, MI',
          minPrice: 200000,
          maxPrice: 500000,
          beds: 3,
        },
        frequency: 'daily',
      };

      const result = await createSavedSearch(input);

      expect(result.success).toBe(true);
      expect(result.id).toBeDefined();
      expect(result.userId).toBe('user-123');
      expect(result.name).toBe('My Ann Arbor Search');
      expect(result.criteria).toEqual(input.criteria);
      expect(result.frequency).toBe('daily');
      expect(result.createdAt).toBeDefined();

      const validated = CreateSavedSearchOutputSchema.safeParse(result);
      expect(validated.success).toBe(true);

      const searches = await readSavedSearches();
      expect(searches).toHaveLength(1);
      expect(searches[0]?.id).toBe(result.id);
    });

    it('should create saved search without frequency', async () => {
      const input: CreateSavedSearchInput = {
        userId: 'user-456',
        name: 'Detroit Search',
        criteria: {
          location: 'Detroit, MI',
        },
      };

      const result = await createSavedSearch(input);

      expect(result.success).toBe(true);
      expect(result.frequency).toBeUndefined();
    });

    it('should throw error for empty criteria', async () => {
      const input: CreateSavedSearchInput = {
        userId: 'user-123',
        name: 'Empty Search',
        criteria: {},
      };

      await expect(createSavedSearch(input)).rejects.toThrow(
        'Search criteria cannot be empty'
      );
    });

    it('should validate output schema compliance', async () => {
      const input: CreateSavedSearchInput = {
        userId: 'user-123',
        name: 'Test Search',
        criteria: { location: 'Ann Arbor, MI' },
      };

      const result = await createSavedSearch(input);
      const validated = CreateSavedSearchOutputSchema.parse(result);

      expect(validated.id).toBe(result.id);
      expect(validated.success).toBe(true);
    });
  });

  describe('listSavedSearches', () => {
    it('should list all searches for a user', async () => {
      await createSavedSearch({
        userId: 'user-123',
        name: 'Search 1',
        criteria: { location: 'Ann Arbor, MI' },
      });

      await createSavedSearch({
        userId: 'user-123',
        name: 'Search 2',
        criteria: { location: 'Detroit, MI' },
      });

      await createSavedSearch({
        userId: 'user-456',
        name: 'Other User Search',
        criteria: { location: 'Chicago, IL' },
      });

      const input: ListSavedSearchesInput = {
        userId: 'user-123',
      };

      const result = await listSavedSearches(input);

      expect(result.userId).toBe('user-123');
      expect(result.totalCount).toBe(2);
      expect(result.searches).toHaveLength(2);
      expect(result.searches[0]?.name).toBe('Search 1');
      expect(result.searches[1]?.name).toBe('Search 2');

      const validated = ListSavedSearchesOutputSchema.safeParse(result);
      expect(validated.success).toBe(true);
    });

    it('should return empty list for user with no searches', async () => {
      const input: ListSavedSearchesInput = {
        userId: 'user-999',
      };

      const result = await listSavedSearches(input);

      expect(result.userId).toBe('user-999');
      expect(result.totalCount).toBe(0);
      expect(result.searches).toHaveLength(0);
    });

    it('should include lastChecked when present', async () => {
      const search = await createSavedSearch({
        userId: 'user-123',
        name: 'Test Search',
        criteria: { location: 'Ann Arbor, MI' },
      });

      const mockListings: ListingSearchResult[] = [];
      await getNewListings(
        {
          userId: 'user-123',
          searchId: search.id,
          limit: 50,
        },
        mockListings
      );

      const result = await listSavedSearches({ userId: 'user-123' });

      expect(result.searches[0]?.lastChecked).toBeDefined();
    });
  });

  describe('deleteSavedSearch', () => {
    it('should delete a saved search successfully', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'To Delete',
        criteria: { location: 'Ann Arbor, MI' },
      });

      const input: DeleteSavedSearchInput = {
        userId: 'user-123',
        searchId: created.id,
      };

      const result = await deleteSavedSearch(input);

      expect(result.deleted).toBe(true);
      expect(result.searchId).toBe(created.id);
      expect(result.message).toContain('To Delete');

      const validated = DeleteSavedSearchOutputSchema.safeParse(result);
      expect(validated.success).toBe(true);

      const searches = await readSavedSearches();
      expect(searches).toHaveLength(0);
    });

    it('should throw SearchNotFoundError for non-existent search', async () => {
      const input: DeleteSavedSearchInput = {
        userId: 'user-123',
        searchId: randomUUID(),
      };

      await expect(deleteSavedSearch(input)).rejects.toThrow(
        SearchNotFoundError
      );
    });

    it('should throw UnauthorizedDeletionError for wrong user', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'Protected Search',
        criteria: { location: 'Ann Arbor, MI' },
      });

      const input: DeleteSavedSearchInput = {
        userId: 'user-456', // Different user
        searchId: created.id,
      };

      await expect(deleteSavedSearch(input)).rejects.toThrow(
        UnauthorizedDeletionError
      );

      const searches = await readSavedSearches();
      expect(searches).toHaveLength(1);
    });
  });

  describe('getNewListings', () => {
    it('should return listings matching all criteria', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'Specific Search',
        criteria: {
          location: 'Ann Arbor',
          minPrice: 200000,
          maxPrice: 400000,
          beds: 3,
          baths: 2,
          propertyType: 'house',
          status: 'active',
        },
      });

      const mockListings: ListingSearchResult[] = [
        {
          listingId: 'listing-1',
          price: 300000,
          status: 'Active',
          propertyType: 'Single Family',
          beds: 3,
          baths: 2,
          sqft: 1800,
          address: '123 Main St',
          city: 'Ann Arbor',
          state: 'MI',
          zipCode: '48104',
          daysOnMarket: 5,
          sourceUrl: 'https://example.com/listing-1',
        },
        {
          listingId: 'listing-2',
          price: 350000,
          status: 'Pending', // Wrong status
          propertyType: 'Single Family',
          beds: 3,
          baths: 2,
          sqft: 1900,
          address: '456 Oak Ave',
          city: 'Ann Arbor',
          state: 'MI',
          zipCode: '48104',
          daysOnMarket: 3,
          sourceUrl: 'https://example.com/listing-2',
        },
        {
          listingId: 'listing-3',
          price: 250000,
          status: 'Active',
          propertyType: 'Single Family',
          beds: 2, // Too few beds
          baths: 2,
          sqft: 1500,
          address: '789 Elm St',
          city: 'Ann Arbor',
          state: 'MI',
          zipCode: '48104',
          daysOnMarket: 7,
          sourceUrl: 'https://example.com/listing-3',
        },
      ];

      const input: GetNewListingsInput = {
        userId: 'user-123',
        searchId: created.id,
        limit: 50,
      };

      const result = await getNewListings(input, mockListings);

      expect(result.searchId).toBe(created.id);
      expect(result.searchName).toBe('Specific Search');
      expect(result.totalCount).toBe(1);
      expect(result.listings).toHaveLength(1);
      expect(result.listings[0]?.listingId).toBe('listing-1');
      expect(result.lastChecked).toBeDefined();

      const validated = GetNewListingsOutputSchema.safeParse(result);
      expect(validated.success).toBe(true);
    });

    it('should filter by sinceDate using daysOnMarket', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'Recent Search',
        criteria: { location: 'Ann Arbor' },
      });

      const twoDaysAgo = new Date();
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

      const mockListings: ListingSearchResult[] = [
        {
          listingId: 'listing-1',
          price: 300000,
          status: 'Active',
          propertyType: 'Single Family',
          beds: 3,
          baths: 2,
          address: '123 Main St',
          city: 'Ann Arbor',
          state: 'MI',
          zipCode: '48104',
          daysOnMarket: 1, // Listed yesterday (new)
          sourceUrl: 'https://example.com/listing-1',
        },
        {
          listingId: 'listing-2',
          price: 350000,
          status: 'Active',
          propertyType: 'Single Family',
          beds: 3,
          baths: 2,
          address: '456 Oak Ave',
          city: 'Ann Arbor',
          state: 'MI',
          zipCode: '48104',
          daysOnMarket: 5, // Listed 5 days ago (old)
          sourceUrl: 'https://example.com/listing-2',
        },
      ];

      const input: GetNewListingsInput = {
        userId: 'user-123',
        searchId: created.id,
        sinceDate: twoDaysAgo.toISOString(),
        limit: 50,
      };

      const result = await getNewListings(input, mockListings);

      expect(result.totalCount).toBe(1);
      expect(result.listings[0]?.listingId).toBe('listing-1');
    });

    it('should respect limit parameter', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'Limited Search',
        criteria: { location: 'Ann Arbor' },
      });

      const mockListings: ListingSearchResult[] = Array.from(
        { length: 10 },
        (_, i) => ({
          listingId: `listing-${i}`,
          price: 300000,
          status: 'Active' as const,
          propertyType: 'Single Family' as const,
          beds: 3,
          baths: 2,
          address: `${i} Main St`,
          city: 'Ann Arbor',
          state: 'MI',
          zipCode: '48104',
          daysOnMarket: 1,
          sourceUrl: `https://example.com/listing-${i}`,
        })
      );

      const input: GetNewListingsInput = {
        userId: 'user-123',
        searchId: created.id,
        limit: 5,
      };

      const result = await getNewListings(input, mockListings);

      expect(result.listings).toHaveLength(5);
      expect(result.totalCount).toBe(5);
    });

    it('should throw SearchNotFoundError for non-existent search', async () => {
      const input: GetNewListingsInput = {
        userId: 'user-123',
        searchId: randomUUID(),
        limit: 50,
      };

      await expect(getNewListings(input, [])).rejects.toBeInstanceOf(
        SearchNotFoundError
      );
    });

    it('should throw UnauthorizedAccessError for wrong user', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'Protected Search',
        criteria: { location: 'Ann Arbor, MI' },
      });

      const input: GetNewListingsInput = {
        userId: 'user-456', // Different user
        searchId: created.id,
        limit: 50,
      };

      await expect(getNewListings(input, [])).rejects.toThrow();
    });

    it('should update lastChecked timestamp', async () => {
      const created = await createSavedSearch({
        userId: 'user-123',
        name: 'Test Search',
        criteria: { location: 'Ann Arbor, MI' },
      });

      const beforeCheck = new Date().toISOString();

      await getNewListings(
        {
          userId: 'user-123',
          searchId: created.id,
          limit: 50,
        },
        []
      );

      const searches = await readSavedSearches();
      const updated = searches.find((s) => s.id === created.id);

      expect(updated?.lastChecked).toBeDefined();
      if (updated?.lastChecked !== undefined) {
        expect(new Date(updated.lastChecked).getTime()).toBeGreaterThanOrEqual(
          new Date(beforeCheck).getTime()
        );
      }
    });
  });
});
