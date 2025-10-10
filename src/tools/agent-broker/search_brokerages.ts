/**
 * Search for real estate brokerages by location
 * Includes agent count and contact information
 */

import type { Page } from 'playwright';
import type { BrokerSource } from '../../types/scraper.js';
import type {
  SearchBrokeragesParams,
  SearchBrokeragesResponse,
  Brokerage
} from './types.js';

/**
 * Parse brokerage data from scraped elements
 */
function parseBrokerage(brokerageData: {
  id: string;
  name: string;
  address: string;
  phone: string;
  email?: string;
  website?: string;
  agentCount: string;
  licenseNumber: string;
  state: string;
}): Brokerage | null {
  try {
    // Validate required fields
    if (
      !brokerageData.id ||
      !brokerageData.name ||
      !brokerageData.address ||
      !brokerageData.phone ||
      !brokerageData.licenseNumber ||
      !brokerageData.state
    ) {
      return null;
    }

    // Parse agent count
    const agentCount = Number.parseInt(brokerageData.agentCount, 10);
    if (Number.isNaN(agentCount) || agentCount < 0) {
      return null;
    }

    // Basic email validation if provided
    if (brokerageData.email && !brokerageData.email.includes('@')) {
      return null;
    }

    const result: Brokerage = {
      brokerageId: brokerageData.id,
      name: brokerageData.name,
      address: brokerageData.address,
      phone: brokerageData.phone,
      agentCount,
      licenseNumber: brokerageData.licenseNumber,
      state: brokerageData.state,
      ...(brokerageData.email !== undefined && brokerageData.email !== '' ? { email: brokerageData.email } : {}),
      ...(brokerageData.website !== undefined && brokerageData.website !== '' ? { website: brokerageData.website } : {})
    };

    return result;
  } catch {
    return null;
  }
}

/**
 * Filter brokerages by minimum agent count
 */
function filterBrokerages(
  brokerages: readonly Brokerage[],
  minAgents?: number
): readonly Brokerage[] {
  if (!minAgents || minAgents <= 0) {
    return brokerages;
  }

  return brokerages.filter(brokerage => brokerage.agentCount >= minAgents);
}

/**
 * Parse brokerage data from broker directory page
 */
async function parseBrokerageDirectory(page: import('playwright').Page): Promise<readonly Brokerage[]> {
  const brokerages = await page.$$eval(
    '.brokerage-card, .broker-card, [data-brokerage-id]',
    (elements) => {
      return elements.map((el) => {
        const brokerageId = el.getAttribute('data-brokerage-id')
          ?? el.getAttribute('data-broker-id')
          ?? '';

        const name = el.querySelector('.brokerage-name, .broker-name, h3, h4')
          ?.textContent?.trim() ?? '';

        const address = el.querySelector('.brokerage-address, .address')
          ?.textContent?.trim() ?? '';

        const phone = el.querySelector('.brokerage-phone, .phone, [href^="tel:"]')
          ?.textContent?.trim() ?? '';

        const email = el.querySelector('.brokerage-email, [href^="mailto:"]')
          ?.textContent?.trim() ?? '';

        const websiteEl = el.querySelector<HTMLAnchorElement>('.brokerage-website, [rel="website"]');
        const website = websiteEl?.href ?? '';

        const agentCountText = el.querySelector('.agent-count, .agents')
          ?.textContent?.trim() ?? '0';

        const licenseNumber = el.querySelector('.license-number, [data-license]')
          ?.textContent?.trim() ?? '';

        const state = el.querySelector('.brokerage-state, .state')
          ?.textContent?.trim() ?? '';

        return {
          brokerageId,
          name,
          address,
          phone,
          email,
          website,
          agentCount: agentCountText,
          licenseNumber,
          state
        };
      }).filter(broker => broker.brokerageId && broker.name);
    }
  );

  const parsedBrokerages: Brokerage[] = [];

  for (const raw of brokerages) {
    const parsed = parseBrokerage({
      id: raw.brokerageId,
      name: raw.name,
      address: raw.address,
      phone: raw.phone,
      email: raw.email,
      website: raw.website,
      agentCount: raw.agentCount,
      licenseNumber: raw.licenseNumber,
      state: raw.state
    });
    if (parsed) {
      parsedBrokerages.push(parsed);
    }
  }

  return parsedBrokerages;
}

/**
 * Search for real estate brokerages
 *
 * @param params - Location and optional minimum agent count
 * @returns Promise with brokerage search results
 */
export async function searchBrokerages(
  params: SearchBrokeragesParams
): Promise<SearchBrokeragesResponse> {
  const { BrowserPool } = await import('../../scrapers/browser-pool.js');
  const { CacheManager } = await import('../../cache/cache-manager.js');
  const { logger } = await import('../../utils/logger.js');

  const browserPool = new BrowserPool({ headless: true, requestsPerMinute: 20 });
  const cache = new CacheManager();

  try {
    // Validate location
    if (!params.location || params.location.trim().length === 0) {
      return {
        status: 'error',
        brokerages: [],
        count: 0,
        message: 'Location parameter is required'
      };
    }

    // Validate optional minAgents parameter
    if (params.minAgents !== undefined && params.minAgents < 1) {
      return {
        status: 'error',
        brokerages: [],
        count: 0,
        message: 'minAgents parameter must be a positive number'
      };
    }

    // Check cache first (7 days for brokerage data)
    const cacheKey = `brokerages:${params.location}:${params.minAgents ?? 0}`;
    const cached = cache.get<readonly Brokerage[]>('publicRecords', cacheKey);

    if (cached) {
      logger.info('Brokerage search cache hit', { location: params.location });
      return {
        status: 'success',
        brokerages: cached,
        count: cached.length
      };
    }

    // Construct brokerage search URL
    const brokerSource: BrokerSource = {
      id: 'brokerage-search',
      name: 'Brokerage Directory',
      baseUrl: 'https://example-broker.com',
      searchUrl: `/brokerages?location=${encodeURIComponent(params.location)}`,
      listingUrlPattern: /.*/,
      enabled: true,
      rateLimit: 20,
      selectors: {
        listingCard: '.brokerage-card',
        price: '.agent-count',
        address: '.brokerage-address',
        beds: '',
        baths: '',
        sqft: '',
        photo: '.brokerage-logo',
        detailsUrl: '.brokerage-link'
      }
    };

    // Acquire browser page
    const { page, release } = await browserPool.acquirePage(brokerSource);

    try {
      // Navigate to brokerage search page
      const searchUrl = `${brokerSource.baseUrl}${brokerSource.searchUrl}`;
      await page.goto(searchUrl, { waitUntil: 'networkidle', timeout: 30000 });

      logger.info('Scraping brokerage search page', { url: searchUrl });

      // Wait for brokerage cards to load
      await page.waitForSelector('.brokerage-card, .broker-card, [data-brokerage-id]', {
        timeout: 10000
      });

      // Parse brokerages
      const brokerages = await parseBrokerageDirectory(page);

      // Filter by minimum agent count
      const filteredBrokerages = filterBrokerages(brokerages, params.minAgents);

      // Cache results (7 days for brokerage data)
      cache.set('publicRecords', cacheKey, filteredBrokerages);

      logger.info('Brokerage search completed', {
        location: params.location,
        total: brokerages.length,
        filtered: filteredBrokerages.length
      });

      return {
        status: 'success',
        brokerages: filteredBrokerages,
        count: filteredBrokerages.length
      };
    } finally {
      await release();
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    logger.error('Brokerage search failed', {
      error: errorMessage,
      location: params.location
    });

    return {
      status: 'error',
      brokerages: [],
      count: 0,
      message: `Failed to search brokerages: ${errorMessage}`
    };
  } finally {
    await browserPool.cleanup();
  }
}
