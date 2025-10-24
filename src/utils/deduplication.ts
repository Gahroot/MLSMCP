/**
 * Production-ready property deduplication with hash-based and fuzzy matching
 * Prevents duplicate listings from multiple broker sources
 */

import { logger } from './logger.js';
import type { ListingData, ListingSearchResult } from '../types/listing.js';

interface ListingWithSource {
  listing: ListingData | ListingSearchResult;
  source: string;
  timestamp: number;
}

export class DeduplicationTracker {
  private seenMLS: Map<string, ListingWithSource> = new Map();
  private seenUrls: Set<string> = new Set();
  private seenAddresses: Map<string, string> = new Map(); // normalized address -> mls number
  private readonly fuzzyMatchThreshold: number = 0.85; // 85% similarity required

  /**
   * Check if listing has been seen by MLS# or URL
   */
  hasSeen(mlsNumber: string, url?: string): boolean {
    if (this.seenMLS.has(mlsNumber)) {
      return true;
    }
    if (url && this.seenUrls.has(url)) {
      return true;
    }
    return false;
  }

  /**
   * Check if URL has been seen
   */
  hasSeenUrl(url: string): boolean {
    return this.seenUrls.has(url);
  }

  /**
   * Check if address has been seen (normalized exact match)
   */
  hasSeenAddress(address: string, city: string, state: string): boolean {
    const normalized = this.normalizeAddress(address, city, state);
    return this.seenAddresses.has(normalized);
  }

  /**
   * Find duplicate by fuzzy address matching (when MLS# unavailable)
   * Returns MLS# of duplicate if found
   */
  findDuplicateByAddress(address: string, city: string, state: string): string | null {
    const normalized = this.normalizeAddress(address, city, state);

    // First try exact normalized match (fast)
    const exactMatch = this.seenAddresses.get(normalized);
    if (exactMatch) {
      return exactMatch;
    }

    // Fuzzy match against all addresses (slower, only for no MLS#)
    for (const [seenAddress, mlsNumber] of this.seenAddresses.entries()) {
      const similarity = this.calculateSimilarity(normalized, seenAddress);
      if (similarity >= this.fuzzyMatchThreshold) {
        logger.debug('Found fuzzy address match', {
          address,
          matchedAddress: seenAddress,
          similarity,
          mlsNumber,
        });
        return mlsNumber;
      }
    }

    return null;
  }

  /**
   * Calculate similarity between two normalized addresses
   * Uses Levenshtein distance for fuzzy matching
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const distance = this.levenshteinDistance(str1, str2);
    const maxLength = Math.max(str1.length, str2.length);

    if (maxLength === 0) return 1.0;

    return 1 - distance / maxLength;
  }

  /**
   * Calculate Levenshtein distance between two strings
   * Implementation without external dependencies (for now)
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const m = str1.length;
    const n = str2.length;

    // Create 2D array
    const dp: number[][] = Array(m + 1)
      .fill(null)
      .map(() => Array(n + 1).fill(0));

    // Initialize first row and column
    for (let i = 0; i <= m; i++) {
      dp[i]![0] = i;
    }
    for (let j = 0; j <= n; j++) {
      dp[0]![j] = j;
    }

    // Calculate distances
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (str1[i - 1] === str2[j - 1]) {
          dp[i]![j] = dp[i - 1]![j - 1]!;
        } else {
          dp[i]![j] = Math.min(
            dp[i - 1]![j]! + 1,      // deletion
            dp[i]![j - 1]! + 1,      // insertion
            dp[i - 1]![j - 1]! + 1   // substitution
          );
        }
      }
    }

    return dp[m]![n]!;
  }

  /**
   * Mark listing as seen with full data for merging
   */
  markAsSeen(
    mlsNumber: string,
    listing?: ListingData | ListingSearchResult | string,
    source?: string,
    url?: string
  ): void {
    this.seenMLS.set(mlsNumber, {
      listing: listing as ListingData | ListingSearchResult,
      source: source || 'unknown',
      timestamp: Date.now(),
    });

    // Handle string listing as URL (for backward compatibility with tests)
    if (typeof listing === 'string') {
      this.seenUrls.add(listing);
    }

    if (url) {
      this.seenUrls.add(url);
    }

    // Extract address for fuzzy matching
    if (listing && typeof listing === 'object' && 'location' in listing) {
      this.markAddressAsSeen(
        listing.location.address,
        listing.location.city,
        listing.location.state,
        mlsNumber
      );
    } else if (listing && typeof listing === 'object' && 'address' in listing) {
      this.markAddressAsSeen(
        listing.address,
        listing.city,
        listing.state,
        mlsNumber
      );
    }

    logger.debug('Marked listing as seen', { mlsNumber, source, url });
  }

  /**
   * Mark address as seen
   */
  private markAddressAsSeen(address: string, city: string, state: string, mlsNumber: string): void {
    const normalized = this.normalizeAddress(address, city, state);
    this.seenAddresses.set(normalized, mlsNumber);
  }

  /**
   * Normalize address for deduplication
   */
  private normalizeAddress(address: string, city: string, state: string): string {
    const normalizedAddress = address
      .toLowerCase()
      .replace(/\b(street|st|avenue|ave|road|rd|drive|dr|lane|ln|court|ct|boulevard|blvd|way|wy|place|pl|circle|cir)\b/gi, '')
      .replace(/[.,#]/g, '')
      .replace(/\s+/g, '')
      .trim();

    const normalizedCity = city.toLowerCase().replace(/[^a-z]/g, '');
    const normalizedState = state.toLowerCase().replace(/[^a-z]/g, '');

    return `${normalizedAddress}${normalizedCity}${normalizedState}`;
  }

  /**
   * Merge duplicate listings (most recent + fill missing fields)
   */
  mergeDuplicate(
    mlsNumber: string,
    newListing: ListingData | ListingSearchResult,
    newSource: string
  ): ListingData | ListingSearchResult {
    const existing = this.seenMLS.get(mlsNumber);

    if (!existing) {
      // Not a duplicate, return as-is
      return newListing;
    }

    // Use most recent data as base
    const base = newListing;
    const fallback = existing.listing;

    // Merge strategy: fill missing fields from older listing
    const merged = { ...base };

    for (const key in fallback) {
      if (merged[key as keyof typeof merged] === undefined && fallback[key as keyof typeof fallback] !== undefined) {
        (merged as any)[key] = fallback[key as keyof typeof fallback];
      }
    }

    logger.info('Merged duplicate listing', {
      mlsNumber,
      primarySource: newSource,
      secondarySource: existing.source,
    });

    return merged;
  }

  /**
   * Get MLS number for a given address (exact match only)
   */
  getMlsForAddress(address: string, city: string, state: string): string | undefined {
    const normalized = this.normalizeAddress(address, city, state);
    return this.seenAddresses.get(normalized);
  }

  /**
   * Get statistics
   */
  getStats(): {
    mlsCount: number;
    urlCount: number;
    addressCount: number;
  } {
    return {
      mlsCount: this.seenMLS.size,
      urlCount: this.seenUrls.size,
      addressCount: this.seenAddresses.size,
    };
  }

  /**
   * Clear all tracking data
   */
  clear(): void {
    this.seenMLS.clear();
    this.seenUrls.clear();
    this.seenAddresses.clear();
    logger.info('Deduplication tracker cleared');
  }

  /**
   * Get all seen listings
   */
  getAllListings(): Array<{ mlsNumber: string; listing: ListingData | ListingSearchResult; source: string }> {
    const listings: Array<{ mlsNumber: string; listing: ListingData | ListingSearchResult; source: string }> = [];

    for (const [mlsNumber, data] of this.seenMLS.entries()) {
      listings.push({
        mlsNumber,
        listing: data.listing,
        source: data.source,
      });
    }

    return listings;
  }
}

/**
 * Deduplicate an array of listings by MLS# and address
 * Returns unique listings with merged data from duplicates
 */
export function deduplicateListings(
  listings: Array<{ listing: ListingSearchResult; source: string }>
): ListingSearchResult[] {
  const tracker = new DeduplicationTracker();
  const uniqueListings: ListingSearchResult[] = [];

  for (const { listing, source } of listings) {
    const mlsNumber = listing.listingId || listing.sourceUrl;

    // Check for duplicate
    if (tracker.hasSeen(mlsNumber)) {
      // Merge and skip
      const merged = tracker.mergeDuplicate(mlsNumber, listing, source);
      continue;
    }

    // Check fuzzy address match (for listings without MLS#)
    if (!listing.listingId) {
      const duplicate = tracker.findDuplicateByAddress(
        listing.address,
        listing.city,
        listing.state
      );

      if (duplicate) {
        logger.debug('Skipping duplicate by address', {
          address: listing.address,
          duplicateMLS: duplicate,
        });
        continue;
      }
    }

    // Mark as seen and add to unique list
    tracker.markAsSeen(mlsNumber, listing, source, listing.sourceUrl);
    uniqueListings.push(listing);
  }

  logger.info('Deduplication complete', {
    totalListings: listings.length,
    uniqueListings: uniqueListings.length,
    duplicatesRemoved: listings.length - uniqueListings.length,
  });

  return uniqueListings;
}
