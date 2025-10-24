/**
 * Get all listings for a specific real estate agent
 * Supports filtering by listing status
 */

import { z } from 'zod';
import type { BrokerSource } from '../../types/scraper.js';
import type {
  GetAgentListingsParams,
  GetAgentListingsResponse,
  AgentListing,
  ListingStatus
} from './types.js';

/**
 * Zod schema for input validation
 */
const GetAgentListingsParamsSchema = z.object({
  agentId: z.string().min(1, 'Agent ID is required'),
  status: z.enum(['active', 'pending', 'sold', 'off_market', 'coming_soon'] as const, { errorMap: () => ({ message: 'Invalid status filter' }) }).optional()
});

/**
 * Type guard to validate listing status
 */
function isValidListingStatus(status: string): status is ListingStatus {
  const validStatuses: readonly ListingStatus[] = [
    'active',
    'pending',
    'sold',
    'off_market',
    'coming_soon'
  ];
  return validStatuses.includes(status as ListingStatus);
}

/**
 * Filter listings by status
 */
function filterListings(
  listings: readonly AgentListing[],
  statusFilter?: ListingStatus
): readonly AgentListing[] {
  if (!statusFilter) {
    return listings;
  }

  return listings.filter(listing => listing.status === statusFilter);
}

/**
 * Get all listings for a specific agent
 *
 * @param params - Agent ID and optional status filter
 * @returns Promise with array of agent listings
 */
export async function getAgentListings(
  params: GetAgentListingsParams
): Promise<GetAgentListingsResponse> {
  const { BrowserPool } = await import('../../scrapers/browser-pool.js');
  const { AgentParser } = await import('../../scrapers/agent-parser.js');
  const { CacheManager } = await import('../../cache/cache-manager.js');
  const { logger } = await import('../../utils/logger.js');

  const browserPool = new BrowserPool({ headless: true, requestsPerMinute: 20 });
  const agentParser = new AgentParser();
  const cache = new CacheManager();

  try {
    // Validate with Zod
    const validatedParams = GetAgentListingsParamsSchema.parse(params);

    // Check cache first
    const cacheKey = `agent:listings:${validatedParams.agentId}:${validatedParams.status ?? 'all'}`;
    const cached = cache.get<readonly AgentListing[]>('agentListings', cacheKey);

    if (cached) {
      logger.info('Agent listings cache hit', { agentId: validatedParams.agentId });
      return {
        status: 'success',
        listings: cached,
        count: cached.length
      };
    }

    const { BrokerPoolManager } = await import('../../scrapers/broker-pool.js');
    const brokerPool = new BrokerPoolManager();
    await brokerPool.loadBrokers();
    const brokers = brokerPool.getAllBrokers();

    if (brokers.length === 0) {
      return {
        status: 'error',
        listings: [],
        count: 0,
        message: 'No brokers available'
      };
    }

    const targetBroker = brokers[0];
    if (!targetBroker) {
      return {
        status: 'error',
        listings: [],
        count: 0,
        message: 'No target broker found'
      };
    }

    const brokerSource: BrokerSource = {
      id: targetBroker.id,
      name: 'Agent Listings',
      baseUrl: targetBroker.url,
      searchUrl: `/agent/${validatedParams.agentId}/listings`,
      listingUrlPattern: /agent\/[^/]+\/listings/,
      enabled: true,
      rateLimit: 20,
      selectors: {
        listingCard: '.listing-card',
        price: '.listing-price',
        address: '.listing-address',
        beds: '.beds',
        baths: '.baths',
        sqft: '.sqft',
        photo: '.listing-photo',
        detailsUrl: '.listing-link'
      }
    };

    const { page, release } = await browserPool.acquirePage(brokerSource);

    try {
      const listingsUrl = `${brokerSource.baseUrl}${brokerSource.searchUrl}`;
      await page.goto(listingsUrl, { waitUntil: 'networkidle', timeout: 30000 });

      logger.info('Scraping agent listings page', { url: listingsUrl, agentId: validatedParams.agentId });

      const listings = await agentParser.parseAgentListings(page, validatedParams.agentId);
      const filteredListings = filterListings(listings, validatedParams.status);

      cache.set('agentListings', cacheKey, filteredListings);

      brokerPool.recordSuccess(targetBroker.id);

      logger.info('Agent listings retrieved', {
        agentId: validatedParams.agentId,
        total: listings.length,
        filtered: filteredListings.length
      });

      return {
        status: 'success',
        listings: filteredListings,
        count: filteredListings.length
      };
    } finally {
      await release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        status: 'error',
        listings: [],
        count: 0,
        message: `Validation error: ${error.errors.map(e => e.message).join(', ')}`
      };
    }

    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    logger.error('Agent listings retrieval failed', {
      error: errorMessage,
      agentId: params.agentId
    });

    return {
      status: 'error',
      listings: [],
      count: 0,
      message: `Failed to retrieve agent listings: ${errorMessage}`
    };
  } finally {
    await browserPool.cleanup();
  }
}

export const schema = {
  name: 'get_agent_listings',
  description: 'Get current property listings for a specific agent with optional status filter',
  inputSchema: {
    type: 'object' as const,
    properties: {
      agentId: {
        type: 'string' as const,
        description: 'Unique agent identifier'
      },
      status: {
        type: 'string' as const,
        description: 'Filter by listing status',
        enum: ['active', 'pending', 'sold', 'off_market', 'coming_soon']
      }
    },
    required: ['agentId']
  }
};
