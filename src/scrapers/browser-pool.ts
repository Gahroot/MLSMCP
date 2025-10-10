/**
 * Playwright Browser Pool with Anti-Bot Detection
 * Manages browser instances with rotation, stealth mode, and rate limiting
 */

import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { getRandomUserAgent, getViewportSize, randomDelay } from '../utils/anti-bot.js';
import { logger } from '../utils/logger.js';
import type { BrokerSource } from '../types/scraper.js';

interface PooledBrowser {
  browser: Browser;
  context: BrowserContext;
  inUse: boolean;
  createdAt: number;
  lastUsed: number;
  requestCount: number;
}

interface RequestQueueItem {
  brokerId: string;
  resolve: (page: Page) => void;
  reject: (error: Error) => void;
  timestamp: number;
}

interface RateLimitTracker {
  requestsInWindow: number;
  windowStart: number;
  lastRequestTime: number;
}

export class BrowserPool {
  private pool: Map<string, PooledBrowser> = new Map();
  private requestQueue: RequestQueueItem[] = [];
  private rateLimiters: Map<string, RateLimitTracker> = new Map();

  private readonly maxBrowsers: number;
  private readonly maxRequestsPerBrowser: number;
  private readonly browserLifetimeMs: number;
  private readonly requestsPerMinute: number;
  private readonly headless: boolean;

  constructor(config?: {
    maxBrowsers?: number;
    maxRequestsPerBrowser?: number;
    browserLifetimeMs?: number;
    requestsPerMinute?: number;
    headless?: boolean;
  }) {
    this.maxBrowsers = config?.maxBrowsers ?? 5;
    this.maxRequestsPerBrowser = config?.maxRequestsPerBrowser ?? 50;
    this.browserLifetimeMs = config?.browserLifetimeMs ?? 30 * 60 * 1000; // 30 minutes
    this.requestsPerMinute = config?.requestsPerMinute ?? 20;
    this.headless = config?.headless ?? true;
  }

  /**
   * Acquire a page for scraping a specific broker
   */
  async acquirePage(broker: BrokerSource): Promise<{ page: Page; release: () => Promise<void> }> {
    await this.enforceRateLimit(broker.id);

    const pooled = await this.getOrCreateBrowser(broker.id);
    pooled.inUse = true;
    pooled.lastUsed = Date.now();
    pooled.requestCount++;

    this.updateRateLimiter(broker.id);

    const page = await pooled.context.newPage();
    await this.setupPage(page, broker);

    const release = async (): Promise<void> => {
      try {
        await page.close();
      } catch (error) {
        logger.error('Failed to close page', { error, brokerId: broker.id });
      } finally {
        pooled.inUse = false;
        await this.processQueue();
      }
    };

    return { page, release };
  }

  /**
   * Get or create a browser for the specified broker
   */
  private async getOrCreateBrowser(brokerId: string): Promise<PooledBrowser> {
    const existing = this.pool.get(brokerId);

    if (existing) {
      const isStale = Date.now() - existing.createdAt > this.browserLifetimeMs;
      const isOverused = existing.requestCount >= this.maxRequestsPerBrowser;

      if (!isStale && !isOverused && !existing.inUse) {
        return existing;
      }

      if (isStale || isOverused) {
        await this.destroyBrowser(brokerId);
      }
    }

    if (this.pool.size >= this.maxBrowsers) {
      await this.evictOldestBrowser();
    }

    return await this.createBrowser(brokerId);
  }

  /**
   * Create a new browser instance with stealth configuration
   */
  private async createBrowser(brokerId: string): Promise<PooledBrowser> {
    const viewport = getViewportSize();

    const browser = await chromium.launch({
      headless: this.headless,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--disable-features=IsolateOrigins,site-per-process',
        '--disable-web-security',
        '--disable-dev-shm-usage',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        `--window-size=${viewport.width},${viewport.height}`
      ]
    });

    const context = await browser.newContext({
      userAgent: getRandomUserAgent(),
      viewport,
      locale: 'en-US',
      timezoneId: 'America/New_York',
      permissions: [],
      javaScriptEnabled: true,
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'DNT': '1',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      }
    });

    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });

      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) => (
        parameters.name === 'notifications'
          ? Promise.resolve({ state: 'denied' } as PermissionStatus)
          : originalQuery(parameters)
      );
    });

    const pooled: PooledBrowser = {
      browser,
      context,
      inUse: false,
      createdAt: Date.now(),
      lastUsed: Date.now(),
      requestCount: 0
    };

    this.pool.set(brokerId, pooled);
    logger.info('Created new browser', { brokerId, poolSize: this.pool.size });

    return pooled;
  }

  /**
   * Setup page with anti-detection and broker-specific configuration
   */
  private async setupPage(page: Page, broker: BrokerSource): Promise<void> {
    await page.setExtraHTTPHeaders(broker.customHeaders ?? {});

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        logger.debug('Browser console error', {
          brokerId: broker.id,
          message: msg.text()
        });
      }
    });

    await page.addInitScript(() => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
        get() { return Math.floor(Math.random() * 100) + 50; }
      });

      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
        get() { return Math.floor(Math.random() * 100) + 50; }
      });
    });

    await randomDelay(100, 500);
  }

  /**
   * Enforce rate limiting for broker requests
   */
  private async enforceRateLimit(brokerId: string): Promise<void> {
    const limiter = this.getRateLimiter(brokerId);
    const now = Date.now();
    const windowDuration = 60 * 1000; // 1 minute

    if (now - limiter.windowStart > windowDuration) {
      limiter.requestsInWindow = 0;
      limiter.windowStart = now;
    }

    if (limiter.requestsInWindow >= this.requestsPerMinute) {
      const waitTime = windowDuration - (now - limiter.windowStart);
      logger.info('Rate limit reached, waiting', { brokerId, waitTime });
      await new Promise(resolve => setTimeout(resolve, waitTime));
      limiter.requestsInWindow = 0;
      limiter.windowStart = Date.now();
    }

    const timeSinceLastRequest = now - limiter.lastRequestTime;
    const minInterval = (60 * 1000) / this.requestsPerMinute;

    if (timeSinceLastRequest < minInterval) {
      const delay = minInterval - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  /**
   * Update rate limiter after request
   */
  private updateRateLimiter(brokerId: string): void {
    const limiter = this.getRateLimiter(brokerId);
    limiter.requestsInWindow++;
    limiter.lastRequestTime = Date.now();
  }

  /**
   * Get or create rate limiter for broker
   */
  private getRateLimiter(brokerId: string): RateLimitTracker {
    let limiter = this.rateLimiters.get(brokerId);

    if (!limiter) {
      limiter = {
        requestsInWindow: 0,
        windowStart: Date.now(),
        lastRequestTime: 0
      };
      this.rateLimiters.set(brokerId, limiter);
    }

    return limiter;
  }

  /**
   * Destroy a specific browser instance
   */
  private async destroyBrowser(brokerId: string): Promise<void> {
    const pooled = this.pool.get(brokerId);

    if (!pooled) {
      return;
    }

    try {
      await pooled.context.close();
      await pooled.browser.close();
      this.pool.delete(brokerId);
      logger.info('Destroyed browser', { brokerId, poolSize: this.pool.size });
    } catch (error) {
      logger.error('Failed to destroy browser', { error, brokerId });
      this.pool.delete(brokerId);
    }
  }

  /**
   * Evict the oldest unused browser from pool
   */
  private async evictOldestBrowser(): Promise<void> {
    let oldestBrokerId: string | undefined;
    let oldestTime = Date.now();

    for (const [brokerId, pooled] of this.pool.entries()) {
      if (!pooled.inUse && pooled.lastUsed < oldestTime) {
        oldestTime = pooled.lastUsed;
        oldestBrokerId = brokerId;
      }
    }

    if (oldestBrokerId !== undefined) {
      await this.destroyBrowser(oldestBrokerId);
    }
  }

  /**
   * Process queued requests
   */
  private async processQueue(): Promise<void> {
    if (this.requestQueue.length === 0) {
      return;
    }

    const item = this.requestQueue.shift();

    if (item === undefined) {
      return;
    }

    try {
      const broker: BrokerSource = {
        id: item.brokerId,
        name: '',
        baseUrl: '',
        searchUrl: '',
        listingUrlPattern: /.*/,
        enabled: true,
        rateLimit: this.requestsPerMinute,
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

      const { page } = await this.acquirePage(broker);
      item.resolve(page);
    } catch (error) {
      item.reject(error as Error);
    }
  }

  /**
   * Get pool statistics
   */
  getStats(): {
    totalBrowsers: number;
    activeBrowsers: number;
    queuedRequests: number;
    averageRequestsPerBrowser: number;
  } {
    let activeBrowsers = 0;
    let totalRequests = 0;

    for (const pooled of this.pool.values()) {
      if (pooled.inUse) {
        activeBrowsers++;
      }
      totalRequests += pooled.requestCount;
    }

    return {
      totalBrowsers: this.pool.size,
      activeBrowsers,
      queuedRequests: this.requestQueue.length,
      averageRequestsPerBrowser: this.pool.size > 0 ? totalRequests / this.pool.size : 0
    };
  }

  /**
   * Cleanup all browsers and close pool
   */
  async cleanup(): Promise<void> {
    const brokerIds = Array.from(this.pool.keys());

    await Promise.all(
      brokerIds.map(brokerId => this.destroyBrowser(brokerId))
    );

    this.pool.clear();
    this.rateLimiters.clear();
    this.requestQueue = [];

    logger.info('Browser pool cleaned up');
  }
}
