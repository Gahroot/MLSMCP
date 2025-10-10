/**
 * Automatic broker discovery service
 * Discovers real estate brokers for any location using search engines
 */

import { logger } from '../utils/logger.js';
import { BrowserPool } from '../scrapers/browser-pool.js';
import type { BrokerSource } from '../types/scraper.js';
import type { Page } from 'playwright';

interface DiscoveredBroker {
  url: string;
  name: string;
  domain: string;
  platform: 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom' | 'unknown';
  confidence: number; // 0-1 score for platform detection
  score: number; // Overall quality score
}

interface PlatformSignature {
  platform: string;
  patterns: {
    scripts?: RegExp[];
    classes?: RegExp[];
    meta?: RegExp[];
    links?: RegExp[];
    endpoints?: string[];
  };
}

/**
 * Platform detection signatures
 */
const PLATFORM_SIGNATURES: PlatformSignature[] = [
  {
    platform: 'idx-broker',
    patterns: {
      scripts: [/idx\.js/, /idxwidgets\.js/, /idx-api\.com/],
      classes: [/IDX-wrapper/, /IDX-results/, /IDX-listingCard/],
      meta: [/idx-broker/i],
      endpoints: ['/idx-search', '/idx/search', '/properties'],
    },
  },
  {
    platform: 'showcase-idx',
    patterns: {
      scripts: [/showcase-sdk\.js/, /showcaseidx\.com/],
      classes: [/showcase-listing/, /showcase-search/],
      meta: [/showcase\s*idx/i],
      endpoints: ['/api/showcase', '/idx/showcase'],
    },
  },
  {
    platform: 'diverse-solutions',
    patterns: {
      scripts: [/ds-idx\.js/, /diversesolutions\.com/],
      classes: [/ds-listings/, /ds-search/, /ds-card/],
      meta: [/diverse\s*solutions/i],
      endpoints: ['/ds-search', '/listings/search'],
    },
  },
];

/**
 * Search for real estate brokers in a location using Z.ai Web Search API
 */
async function searchBrokersViaSearchEngine(
  city: string,
  state: string
): Promise<string[]> {
  const query = `real estate agents ${city} ${state}`;
  const apiKey = process.env.ZAI_API_KEY;

  if (!apiKey) {
    logger.warn('Z.ai API key not configured, broker discovery disabled', {
      city,
      state,
      hint: 'Set ZAI_API_KEY environment variable to enable automatic discovery',
    });
    return [];
  }

  try {
    const response = await fetch('https://api.z.ai/api/paas/v4/web_search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        search_engine: 'search-prime',
        search_query: query,
        count: 20,
        search_recency_filter: 'noLimit',
      }),
    });

    if (!response.ok) {
      throw new Error(`Z.ai API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as {
      search_result: Array<{
        title: string;
        content: string;
        link: string;
        media?: string;
        icon?: string;
        refer?: string;
        publish_date?: string;
      }>;
    };

    // Extract domains from search results
    const domains = data.search_result
      .map((result) => {
        try {
          const url = new URL(result.link);
          return url.hostname;
        } catch {
          return null;
        }
      })
      .filter((domain): domain is string => {
        if (!domain) return false;

        // Filter out aggregator sites
        const excludeDomains = [
          'zillow.com',
          'realtor.com',
          'redfin.com',
          'trulia.com',
          'homes.com',
          'homesnap.com',
          'facebook.com',
          'instagram.com',
          'yelp.com',
          'google.com',
          'bing.com',
          'wikipedia.org',
          'youtube.com',
        ];
        return !excludeDomains.some((excluded) => domain.includes(excluded));
      });

    // Deduplicate
    const uniqueDomains = [...new Set(domains)].slice(0, 20);

    logger.info('Discovered broker domains via Z.ai search', {
      city,
      state,
      count: uniqueDomains.length,
      totalResults: data.search_result.length,
    });

    return uniqueDomains;
  } catch (error) {
    logger.error('Z.ai search failed', {
      city,
      state,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/**
 * Detect IDX platform for a broker website
 */
async function detectPlatform(page: Page, domain: string): Promise<{
  platform: string;
  confidence: number;
}> {
  try {
    // Collect all signals
    const signals = await page.evaluate(() => {
      const scripts = Array.from(document.querySelectorAll('script[src]'))
        .map((s) => (s as HTMLScriptElement).src)
        .join(' ');

      const classes = Array.from(document.querySelectorAll('[class]'))
        .map((el) => el.className)
        .join(' ');

      const meta = Array.from(document.querySelectorAll('meta'))
        .map((m) => `${m.getAttribute('name')}=${m.getAttribute('content')}`)
        .join(' ');

      const links = Array.from(document.querySelectorAll('link[href]'))
        .map((l) => (l as HTMLLinkElement).href)
        .join(' ');

      return { scripts, classes, meta, links };
    });

    // Score each platform
    const platformScores: Array<{ platform: string; score: number }> = [];

    for (const signature of PLATFORM_SIGNATURES) {
      let score = 0;
      let totalChecks = 0;

      // Check script patterns
      if (signature.patterns.scripts) {
        for (const pattern of signature.patterns.scripts) {
          totalChecks++;
          if (pattern.test(signals.scripts)) score++;
        }
      }

      // Check class patterns
      if (signature.patterns.classes) {
        for (const pattern of signature.patterns.classes) {
          totalChecks++;
          if (pattern.test(signals.classes)) score++;
        }
      }

      // Check meta patterns
      if (signature.patterns.meta) {
        for (const pattern of signature.patterns.meta) {
          totalChecks++;
          if (pattern.test(signals.meta)) score++;
        }
      }

      // Check link patterns
      if (signature.patterns.links) {
        for (const pattern of signature.patterns.links) {
          totalChecks++;
          if (pattern.test(signals.links)) score++;
        }
      }

      const confidence = totalChecks > 0 ? score / totalChecks : 0;

      platformScores.push({
        platform: signature.platform,
        score: confidence,
      });
    }

    // Get highest scoring platform
    const best = platformScores.reduce((a, b) => (a.score > b.score ? a : b), {
      platform: 'unknown',
      score: 0,
    });

    logger.debug('Platform detection results', {
      domain,
      platform: best.platform,
      confidence: best.score,
    });

    return {
      platform: best.platform,
      confidence: best.score,
    };
  } catch (error) {
    logger.error('Platform detection failed', {
      domain,
      error: error instanceof Error ? error.message : String(error),
    });

    return {
      platform: 'unknown',
      confidence: 0,
    };
  }
}

/**
 * Score broker quality (simple heuristic for now)
 */
function scoreBroker(domain: string, platform: string, confidence: number): number {
  let score = confidence * 100; // Base score from platform confidence

  // Boost for .com domains
  if (domain.endsWith('.com')) score += 10;

  // Boost for known platforms
  if (platform !== 'unknown' && platform !== 'custom') score += 20;

  // Penalize very long domains (might be spam)
  if (domain.length > 40) score -= 20;

  return Math.max(0, Math.min(100, score));
}

/**
 * Discover brokers for a location
 */
export async function discoverBrokersForLocation(
  city: string,
  state: string,
  count: number = 10
): Promise<DiscoveredBroker[]> {
  logger.info('Starting broker discovery', { city, state, count });

  // Step 1: Search for broker domains
  const domains = await searchBrokersViaSearchEngine(city, state);

  if (domains.length === 0) {
    logger.warn('No brokers discovered via search', { city, state });
    return [];
  }

  // Step 2: Detect platform for each broker
  const browserPool = new BrowserPool();
  const discoveredBrokers: DiscoveredBroker[] = [];

  try {
    for (const domain of domains.slice(0, count * 2)) {
      // Check 2x count to filter later
      try {
        const url = `https://${domain}`;

        const { page, release } = await browserPool.acquirePage({
          id: `discovery-${domain}`,
          name: 'Broker Discovery',
          baseUrl: url,
          searchUrl: url,
          listingUrlPattern: /.*/,
          enabled: true,
          rateLimit: 10,
          selectors: {
            listingCard: '',
            price: '',
            address: '',
            beds: '',
            baths: '',
            sqft: '',
            photo: '',
            detailsUrl: '',
          },
        });

        try {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });

          // Extract broker name from page title or h1
          const name = await page
            .evaluate(() => {
              return (
                document.querySelector('h1')?.textContent?.trim() ||
                document.title ||
                'Unknown Broker'
              );
            })
            .catch(() => 'Unknown Broker');

          // Detect platform
          const detection = await detectPlatform(page, domain);

          // Score broker
          const score = scoreBroker(domain, detection.platform, detection.confidence);

          discoveredBrokers.push({
            url,
            name,
            domain,
            platform: detection.platform as any,
            confidence: detection.confidence,
            score,
          });

          logger.info('Broker discovered', {
            domain,
            name,
            platform: detection.platform,
            confidence: detection.confidence,
            score,
          });
        } finally {
          await release();
        }
      } catch (error) {
        logger.error('Failed to check broker', {
          domain,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } finally {
    await browserPool.cleanup();
  }

  // Step 3: Filter and sort
  const qualified = discoveredBrokers
    .filter((b) => b.confidence >= 0.3 && b.score >= 40) // Minimum thresholds
    .sort((a, b) => b.score - a.score)
    .slice(0, count);

  logger.info('Broker discovery complete', {
    city,
    state,
    total: domains.length,
    discovered: discoveredBrokers.length,
    qualified: qualified.length,
  });

  return qualified;
}

/**
 * Convert discovered broker to BrokerSource format
 */
export function toBrokerSource(
  broker: DiscoveredBroker,
  market: string
): BrokerSource {
  return {
    id: `${broker.domain.replace(/[^a-z0-9]/gi, '-')}-${market}`,
    name: broker.name,
    baseUrl: broker.url,
    searchUrl: `${broker.url}/search`,
    listingUrlPattern: new RegExp(broker.domain.replace(/\./g, '\\.')),
    enabled: true,
    rateLimit: 20,
    selectors: {
      // Default selectors - will be overridden by specific parsers
      listingCard: '.listing-card, .property-card, .result-card',
      price: '.price, .listing-price',
      address: '.address, .listing-address',
      beds: '.beds, .bedrooms',
      baths: '.baths, .bathrooms',
      sqft: '.sqft, .square-feet',
      photo: '.photo img, .listing-image',
      detailsUrl: 'a',
    },
  };
}
