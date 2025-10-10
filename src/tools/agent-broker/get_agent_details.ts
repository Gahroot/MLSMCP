/**
 * Get detailed information about a specific real estate agent
 * Includes profile, contact, licenses, and reviews
 */

import { z } from 'zod';
import type {
  GetAgentDetailsParams,
  GetAgentDetailsResponse,
  AgentProfile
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
const GetAgentDetailsParamsSchema = z.object({
  agentId: z.string().min(1, 'Agent ID is required')
});

/**
 * Get detailed agent profile
 *
 * @param params - Agent ID to retrieve
 * @returns Promise with full agent profile or null if not found
 */
export async function getAgentDetails(
  params: GetAgentDetailsParams
): Promise<GetAgentDetailsResponse> {
  const browserPool = new BrowserPool({ headless: true, requestsPerMinute: 20 });
  const brokerPool = new BrokerPoolManager();
  const agentParser = new AgentParser();
  const cache = new CacheManager();

  try {
    const validatedParams = GetAgentDetailsParamsSchema.parse(params);

    const cacheKey = `agent:profile:${validatedParams.agentId}`;
    const cached = cache.get<AgentProfile>('agentProfiles', cacheKey);

    if (cached) {
      logger.info('Agent profile cache hit', { agentId: validatedParams.agentId });
      return {
        status: 'success',
        agent: cached
      };
    }

    await brokerPool.loadBrokers();
    const brokers = brokerPool.getAllBrokers();

    if (brokers.length === 0) {
      throw new NotFoundError('No brokers available');
    }

    const targetBroker = brokers[0];
    if (!targetBroker) {
      throw new NotFoundError('No target broker found');
    }

    const brokerSource: BrokerSource = {
      id: targetBroker.id,
      name: 'Agent Profile',
      baseUrl: targetBroker.url,
      searchUrl: `/agent/${validatedParams.agentId}`,
      listingUrlPattern: /agent\/[^/]+$/,
      enabled: true,
      rateLimit: 20,
      selectors: {
        listingCard: '.agent-profile',
        price: '.agent-rating',
        address: '.agent-address',
        beds: '.agent-beds',
        baths: '.agent-baths',
        sqft: '.agent-sqft',
        photo: '.agent-photo',
        detailsUrl: '.agent-details-link'
      }
    };

    const { page, release } = await browserPool.acquirePage(brokerSource);

    try {
      const profileUrl = `${brokerSource.baseUrl}${brokerSource.searchUrl}`;
      await page.goto(profileUrl, { waitUntil: 'networkidle', timeout: 30000 });

      logger.info('Scraping agent profile page', { url: profileUrl, agentId: validatedParams.agentId });

      const agentProfile = await agentParser.parseAgentProfile(page, validatedParams.agentId);

      cache.set('agentProfiles', cacheKey, agentProfile);

      brokerPool.recordSuccess(targetBroker.id);

      logger.info('Agent profile retrieved', {
        agentId: validatedParams.agentId,
        name: agentProfile.name
      });

      return {
        status: 'success',
        agent: agentProfile
      };
    } finally {
      await release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        status: 'error',
        agent: null,
        message: `Validation error: ${error.errors.map(e => e.message).join(', ')}`
      };
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

    logger.error('Agent profile retrieval failed', {
      error: errorMessage,
      agentId: params.agentId
    });

    return {
      status: 'error',
      agent: null,
      message: `Failed to retrieve agent details: ${errorMessage}`
    };
  } finally {
    await browserPool.cleanup();
  }
}

export const schema = {
  name: 'get_agent_details',
  description: 'Get detailed agent profile including licenses, reviews, and contact information',
  inputSchema: {
    type: 'object' as const,
    properties: {
      agentId: {
        type: 'string' as const,
        description: 'Unique agent identifier'
      }
    },
    required: ['agentId']
  }
};
