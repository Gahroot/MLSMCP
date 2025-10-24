/**
 * Search real estate agents by location with optional filters
 * Uses BrokerPool rotation and AgentParser for scraping
 */

import { z } from 'zod';
import type {
  SearchAgentsParams,
  SearchAgentsResponse,
  AgentSearchResult,
  AgentSpecialization
} from './types.js';
import { BrowserPool } from '../../scrapers/browser-pool.js';
import { BrokerPoolManager } from '../../scrapers/broker-pool.js';
import { AgentParser } from '../../scrapers/agent-parser.js';
import { CacheManager } from '../../cache/cache-manager.js';
import { logger } from '../../utils/logger.js';
import { NotFoundError } from '../../utils/errors.js';
import type { BrokerSource as BrokerPoolSource } from '../../scrapers/broker-pool.js';
import type { BrokerSource } from '../../types/scraper.js';

/**
 * Zod schema for input validation
 */
const SearchAgentsParamsSchema = z.object({
  location: z.string().min(1, 'Location parameter is required'),
  specialization: z.enum([
    'buyer',
    'seller',
    'luxury',
    'commercial',
    'investment',
    'rental',
    'new_construction',
    'relocation',
    'foreclosure'
  ] as const, { errorMap: () => ({ message: 'Invalid specialization' }) }).optional(),
  minRating: z.number().min(0).max(5, 'minRating must be between 1 and 5').optional()
});

/**
 * Type guard for AgentSpecialization validation
 */
function isValidSpecialization(spec: unknown): spec is AgentSpecialization {
  const validSpecs: readonly AgentSpecialization[] = [
    'buyer', 'seller', 'luxury', 'commercial', 'investment',
    'rental', 'new_construction', 'relocation', 'foreclosure'
  ];
  return typeof spec === 'string' && validSpecs.includes(spec as AgentSpecialization);
}

/**
 * Filter agents based on search criteria
 */
function filterAgents(
  agents: readonly AgentSearchResult[],
  params: SearchAgentsParams
): readonly AgentSearchResult[] {
  return agents.filter(agent => {
    if (params.specialization && !agent.specializations.includes(params.specialization)) {
      return false;
    }

    if (params.minRating !== undefined && agent.rating < params.minRating) {
      return false;
    }

    return true;
  });
}

/**
 * Search for real estate agents
 *
 * @param params - Search parameters (location required, filters optional)
 * @returns Promise with agent search results
 */
export async function searchAgents(
  params: SearchAgentsParams
): Promise<SearchAgentsResponse> {
  const browserPool = new BrowserPool({ headless: true, requestsPerMinute: 20 });
  const brokerPool = new BrokerPoolManager();
  const agentParser = new AgentParser();
  const cache = new CacheManager();

  try {
    const validatedParams = SearchAgentsParamsSchema.parse(params);

    const cacheKey = `agents:${validatedParams.location}:${validatedParams.specialization ?? 'all'}:${validatedParams.minRating ?? 0}`;
    const cached = cache.get<readonly AgentSearchResult[]>('agentProfiles', cacheKey);

    if (cached) {
      logger.info('Agent search cache hit', { location: validatedParams.location });
      return {
        status: 'success',
        agents: cached,
        count: cached.length
      };
    }

    await brokerPool.loadBrokers();
    const brokers = brokerPool.selectBrokersForQuery(validatedParams.location, 2);

    if (brokers.length === 0) {
      throw new NotFoundError('No brokers available for location', {
        location: validatedParams.location
      });
    }

    const targetBroker = brokers[0];
    if (!targetBroker) {
      throw new NotFoundError('No target broker found');
    }

    const brokerSource: BrokerSource = {
      id: targetBroker.id,
      name: 'Agent Directory',
      baseUrl: targetBroker.url,
      searchUrl: `/agents?location=${encodeURIComponent(validatedParams.location)}`,
      listingUrlPattern: /agent/,
      enabled: true,
      rateLimit: 20,
      selectors: {
        listingCard: '.agent-card',
        price: '.agent-rating',
        address: '.agent-location',
        beds: '.agent-beds',
        baths: '.agent-baths',
        sqft: '.agent-sqft',
        photo: '.agent-photo',
        detailsUrl: '.agent-link'
      }
    };

    const { page, release } = await browserPool.acquirePage(brokerSource);

    try {
      const searchUrl = `${brokerSource.baseUrl}${brokerSource.searchUrl}`;
      await page.goto(searchUrl, { waitUntil: 'networkidle', timeout: 30000 });

      logger.info('Scraping agent search page', { url: searchUrl });

      const agents = await agentParser.parseAgentSearchResults(page);
      const filterParams: SearchAgentsParams = {
        location: validatedParams.location,
        ...(validatedParams.specialization && { specialization: validatedParams.specialization }),
        ...(validatedParams.minRating !== undefined && { minRating: validatedParams.minRating })
      };
      const filteredAgents = filterAgents(agents, filterParams);

      cache.set('agentProfiles', cacheKey, filteredAgents);

      brokerPool.recordSuccess(targetBroker.id);

      logger.info('Agent search completed', {
        location: validatedParams.location,
        total: agents.length,
        filtered: filteredAgents.length
      });

      return {
        status: 'success',
        agents: filteredAgents,
        count: filteredAgents.length
      };
    } finally {
      await release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        status: 'error',
        agents: [],
        count: 0,
        message: `Validation error: ${error.errors.map(e => e.message).join(', ')}`
      };
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

    logger.error('Agent search failed', {
      error: errorMessage,
      location: params.location
    });

    return {
      status: 'error',
      agents: [],
      count: 0,
      message: `Failed to search agents: ${errorMessage}`
    };
  } finally {
    await browserPool.cleanup();
  }
}

export const schema = {
  name: 'search_agents',
  description: 'Search for real estate agents by location with optional filters',
  inputSchema: {
    type: 'object' as const,
    properties: {
      location: {
        type: 'string' as const,
        description: 'Location to search (e.g., "Birmingham, MI")'
      },
      specialization: {
        type: 'string' as const,
        description: 'Agent specialization filter',
        enum: ['buyer', 'seller', 'luxury', 'commercial', 'investment', 'rental', 'new_construction', 'relocation', 'foreclosure']
      },
      minRating: {
        type: 'number' as const,
        description: 'Minimum rating (0-5)',
        minimum: 0,
        maximum: 5
      }
    },
    required: ['location']
  }
};
