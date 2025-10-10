/**
 * Search Listings Tool
 * Searches for real estate listings using broker pool rotation
 */

import { z } from 'zod';
import { readFile, access } from 'fs/promises';
import { BrowserPool } from '../../scrapers/browser-pool.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { IdxBrokerParser } from '../../scrapers/idx-broker-parser.js';
import { ShowcaseIdxParser } from '../../scrapers/showcase-idx-parser.js';
import { DiverseSolutionsParser } from '../../scrapers/diverse-solutions-parser.js';
import { logger } from '../../utils/logger.js';
import { NetworkError, TimeoutError, ParseError } from '../../utils/errors.js';
import type { ListingSearchResult, PropertyStatus, PropertyType } from '../../types/listing.js';
import { ListingSearchResultSchema } from '../../types/listing.js';
import { deduplicateListings } from '../../utils/deduplication.js';
import { discoverBrokersForLocation, toBrokerSource } from '../../services/broker-discovery.js';
import { getCachedBrokers, cacheBrokers, updateBrokerStats } from '../../services/broker-cache.js';
import type { BrokerSource } from '../../types/scraper.js';

interface BrokerConfig {
  id: string;
  url: string;
  market: string;
  idxPlatform: 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom' | 'unknown';
  weight: number;
  lastUsed: number;
  failureCount: number;
  status: 'active' | 'inactive' | 'blocked';
}

interface BrokerSourceConfig {
  brokers: BrokerConfig[];
}

export const SearchListingsInputSchema = z.object({
  location: z.string().min(1, 'Location is required'),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  propertyType: z.enum([
    'Single Family',
    'Condo',
    'Townhouse',
    'Multi-Family',
    'Land',
    'Commercial',
    'Mobile/Manufactured',
    'Apartment',
  ]).optional(),
  status: z.enum([
    'Active',
    'Pending',
    'Sold',
    'Contingent',
    'Coming Soon',
    'Off Market',
    'Withdrawn',
    'Expired',
  ]).optional(),
});

export type SearchListingsInput = z.infer<typeof SearchListingsInputSchema>;

export interface SearchListingsOutput {
  results: ListingSearchResult[];
  totalCount: number;
  searchParams: SearchListingsInput;
  executionTimeMs: number;
  cached: boolean;
}

/**
 * Search for listings using broker pool and caching
 */
export async function searchListings(
  input: SearchListingsInput,
  browserPool: BrowserPool,
  cache: CacheManager,
  configPath: string = '/home/groot/daddy/mlsscrape/config/broker-sources.json'
): Promise<SearchListingsOutput> {
  const startTime = Date.now();

  const validatedInput = SearchListingsInputSchema.parse(input);

  const cacheKey = generateCacheKey(validatedInput);

  const cached = cache.get<SearchListingsOutput>('activeListings', cacheKey);
  if (cached !== undefined) {
    logger.info('Cache hit for search', { cacheKey });
    return {
      ...cached,
      cached: true,
    };
  }

  const market = parseMarketFromLocation(validatedInput.location);

  // Try manual config first, fall back to automatic discovery
  let eligibleBrokers: BrokerConfig[] = [];
  let usedDiscovery = false;

  try {
    await access(configPath);
    const configData = await readFile(configPath, 'utf-8');
    const config: BrokerSourceConfig = JSON.parse(configData);
    eligibleBrokers = selectBrokersForMarket(config.brokers, market, 2);

    if (eligibleBrokers.length > 0) {
      logger.info('Using manual broker configuration', { market, count: eligibleBrokers.length });
    }
  } catch {
    // Manual config not available or no brokers for market
  }

  // Automatic discovery if no manual brokers found
  if (eligibleBrokers.length === 0) {
    logger.info('No manual brokers configured, checking cache then discovery', { market });

    const locationParts = validatedInput.location.split(',').map(s => s.trim());
    if (locationParts.length !== 2 || !locationParts[0] || !locationParts[1]) {
      throw new Error('Invalid location format. Use "City, State" format.');
    }
    const [city, state] = locationParts;
    const stateAbbrev = state.length === 2 ? state : getStateAbbreviation(state);

    // Check cache first
    const cached = await getCachedBrokers(market);
    let discovered: Array<{
      url: string;
      name: string;
      domain: string;
      platform: 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom' | 'unknown';
      confidence: number;
      score: number;
    }> = [];

    if (cached && cached.length > 0) {
      logger.info('Using cached discovered brokers', { market, count: cached.length });
      discovered = cached;
    } else {
      logger.info('Cache miss, starting fresh discovery', { market });
      discovered = await discoverBrokersForLocation(city, stateAbbrev, 3);

      if (discovered.length === 0) {
        throw new NetworkError('No brokers available (manual or discovered)', { market });
      }

      // Cache for future queries
      await cacheBrokers(market, discovered);
    }

    // Convert discovered brokers to BrokerConfig format
    eligibleBrokers = discovered.map(broker => ({
      id: `${broker.domain.replace(/[^a-z0-9]/gi, '-')}-${market}`,
      url: broker.url,
      market,
      idxPlatform: broker.platform,
      weight: Math.floor(broker.score),
      lastUsed: 0,
      failureCount: 0,
      status: 'active' as const,
    }));

    usedDiscovery = true;
    logger.info('Using automatically discovered brokers', {
      market,
      count: eligibleBrokers.length,
      brokers: eligibleBrokers.map(b => b.url),
      fromCache: cached !== null,
    });
  }

  const allListingsWithSource: Array<{ listing: ListingSearchResult; source: string }> = [];

  for (const broker of eligibleBrokers) {
    try {
      const brokerSource = {
        id: broker.id,
        name: broker.id,
        baseUrl: broker.url,
        searchUrl: buildSearchUrl(broker.url, validatedInput),
        listingUrlPattern: /.*/,
        enabled: broker.status === 'active',
        rateLimit: 20,
        selectors: {
          listingCard: '',
          price: '',
          address: '',
          beds: '',
          baths: '',
          sqft: '',
          photo: '',
          detailsUrl: ''
        }
      };

      const { page, release } = await browserPool.acquirePage(brokerSource);

      try {
        await page.goto(brokerSource.searchUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 30000
        });

        let searchResults: ListingSearchResult[] = [];

        if (broker.idxPlatform === 'idx-broker') {
          const parser = new IdxBrokerParser();
          searchResults = await parser.parseSearchResults(page);
        } else if (broker.idxPlatform === 'showcase-idx') {
          const parser = new ShowcaseIdxParser();
          const rawResults = await parser.parseSearchResults(page);
          for (const raw of rawResults) {
            const result: ListingSearchResult = {
              listingId: raw.id,
              price: 0,
              status: validatedInput.status ?? 'Active',
              propertyType: validatedInput.propertyType ?? 'Single Family',
              beds: 0,
              baths: 0,
              address: '',
              city: '',
              state: '',
              zipCode: '',
              sourceUrl: raw.url,
            };
            searchResults.push(result);
          }
        } else if (broker.idxPlatform === 'diverse-solutions') {
          const parser = new DiverseSolutionsParser();
          const rawResults = await parser.parseSearchResults(page);
          for (const raw of rawResults) {
            const result: ListingSearchResult = {
              listingId: raw.id,
              price: 0,
              status: validatedInput.status ?? 'Active',
              propertyType: validatedInput.propertyType ?? 'Single Family',
              beds: 0,
              baths: 0,
              address: '',
              city: '',
              state: '',
              zipCode: '',
              sourceUrl: raw.url,
            };
            searchResults.push(result);
          }
        }

        // Collect all results with source information
        for (const result of searchResults.slice(0, 20)) {
          allListingsWithSource.push({
            listing: result,
            source: broker.id,
          });
        }

        logger.info('Scraped search results', {
          brokerId: broker.id,
          count: searchResults.length
        });

        // Update broker stats if using discovery
        if (usedDiscovery) {
          const domain = new URL(broker.url).hostname;
          await updateBrokerStats(market, domain, true);
        }

      } catch (error) {
        logger.error('Failed to scrape broker', {
          brokerId: broker.id,
          error: error instanceof Error ? error.message : String(error)
        });

        // Update failure stats if using discovery
        if (usedDiscovery) {
          const domain = new URL(broker.url).hostname;
          await updateBrokerStats(market, domain, false);
        }
      } finally {
        await release();
      }

    } catch (error) {
      logger.error('Failed to acquire page', {
        brokerId: broker.id,
        error: error instanceof Error ? error.message : String(error)
      });

      // Update failure stats if using discovery
      if (usedDiscovery) {
        try {
          const domain = new URL(broker.url).hostname;
          await updateBrokerStats(market, domain, false);
        } catch {
          // Ignore URL parsing errors
        }
      }
    }
  }

  // Deduplicate across all broker sources using hash-based + fuzzy matching
  const uniqueListings = deduplicateListings(allListingsWithSource);

  const output: SearchListingsOutput = {
    results: uniqueListings,
    totalCount: uniqueListings.length,
    searchParams: validatedInput,
    executionTimeMs: Date.now() - startTime,
    cached: false,
  };

  cache.set('activeListings', cacheKey, output, 900);

  logger.info('Search completed', {
    totalResults: uniqueListings.length,
    brokerCount: eligibleBrokers.length,
    duplicatesRemoved: allListingsWithSource.length - uniqueListings.length,
    durationMs: output.executionTimeMs,
    usedAutoDiscovery: usedDiscovery,
  });

  return output;
}

function generateCacheKey(params: SearchListingsInput): string {
  const parts: string[] = [
    `loc:${params.location.toLowerCase().replace(/\s+/g, '-')}`,
  ];

  if (params.minPrice !== undefined) parts.push(`minp:${params.minPrice}`);
  if (params.maxPrice !== undefined) parts.push(`maxp:${params.maxPrice}`);
  if (params.beds !== undefined) parts.push(`beds:${params.beds}`);
  if (params.baths !== undefined) parts.push(`baths:${params.baths}`);
  if (params.propertyType !== undefined) parts.push(`type:${params.propertyType.replace(/\s+/g, '-')}`);
  if (params.status !== undefined) parts.push(`status:${params.status.replace(/\s+/g, '-')}`);

  return `search:${parts.join(':')}`;
}

function parseMarketFromLocation(location: string): string {
  const normalized = location.toLowerCase().trim();

  const cityStateMatch = normalized.match(/^([a-z\s]+),\s*([a-z]{2}|[a-z\s]+)$/);
  if (cityStateMatch !== null && cityStateMatch[1] !== undefined && cityStateMatch[2] !== undefined) {
    const city = cityStateMatch[1].trim().replace(/\s+/g, '-');
    const state = cityStateMatch[2].trim();

    const stateAbbrev = state.length === 2 ? state : getStateAbbreviation(state);

    return `${city}-${stateAbbrev}`;
  }

  if (/^\d{5}$/.test(normalized)) {
    throw new Error('Zip code lookup not yet implemented. Please use "City, State" format.');
  }

  throw new Error('Invalid location format. Use "City, State" or "City, ST" format.');
}

function getStateAbbreviation(stateName: string): string {
  const stateMap: Record<string, string> = {
    'michigan': 'mi',
    'california': 'ca',
    'texas': 'tx',
    'florida': 'fl',
    'new york': 'ny',
  };

  return stateMap[stateName.toLowerCase()] ?? stateName.substring(0, 2);
}

function selectBrokersForMarket(
  brokers: BrokerConfig[],
  market: string,
  count: number
): BrokerConfig[] {
  const eligibleBrokers = brokers.filter(
    b => b.market === market && b.status === 'active' && b.failureCount < 3
  );

  eligibleBrokers.sort((a, b) => b.weight - a.weight);

  return eligibleBrokers.slice(0, count);
}

function buildSearchUrl(baseUrl: string, params: SearchListingsInput): string {
  const url = new URL(baseUrl);

  if (params.minPrice !== undefined) url.searchParams.set('minPrice', params.minPrice.toString());
  if (params.maxPrice !== undefined) url.searchParams.set('maxPrice', params.maxPrice.toString());
  if (params.beds !== undefined) url.searchParams.set('beds', params.beds.toString());
  if (params.baths !== undefined) url.searchParams.set('baths', params.baths.toString());
  if (params.propertyType !== undefined) url.searchParams.set('type', params.propertyType);
  if (params.status !== undefined) url.searchParams.set('status', params.status);

  return url.toString();
}
