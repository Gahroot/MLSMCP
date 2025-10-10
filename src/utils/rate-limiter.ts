/**
 * Per-domain rate limiter with exponential backoff
 * Ensures respectful scraping by limiting requests per domain
 */

import { logger } from './logger.js';

interface RateLimitConfig {
  requestsPerMinute: number;
  delayBetweenRequestsMs: number;
  maxRetries: number;
  baseBackoffMs: number;
}

interface DomainTracker {
  lastRequestTime: number;
  requestsInWindow: number;
  windowStart: number;
  pendingRequests: number;
}

export class RateLimiter {
  private domainTrackers: Map<string, DomainTracker> = new Map();
  private config: RateLimitConfig;
  private readonly windowDurationMs: number = 60 * 1000; // 1 minute

  constructor(config?: Partial<RateLimitConfig>) {
    this.config = {
      requestsPerMinute: config?.requestsPerMinute ?? 20,
      delayBetweenRequestsMs: config?.delayBetweenRequestsMs ?? 2000,
      maxRetries: config?.maxRetries ?? 3,
      baseBackoffMs: config?.baseBackoffMs ?? 1000,
    };
  }

  /**
   * Wait for rate limit clearance before making request
   * @param domain - Domain to rate limit
   * @returns Promise that resolves when request can proceed
   */
  async waitForSlot(domain: string): Promise<void> {
    const tracker = this.getOrCreateTracker(domain);
    tracker.pendingRequests++;

    try {
      await this.enforceWindowLimit(domain, tracker);
      await this.enforceDelayBetweenRequests(domain, tracker);

      // Update tracker
      tracker.lastRequestTime = Date.now();
      tracker.requestsInWindow++;
    } finally {
      tracker.pendingRequests--;
    }
  }

  /**
   * Execute a function with rate limiting and retry logic
   * @param domain - Domain being requested
   * @param fn - Function to execute
   * @returns Result of function execution
   */
  async execute<T>(domain: string, fn: () => Promise<T>): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
      try {
        await this.waitForSlot(domain);
        const result = await fn();

        // Reset error count on success
        return result;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Check if it's a rate limit error (429)
        const isRateLimitError = this.isRateLimitError(error);

        if (attempt < this.config.maxRetries - 1) {
          const backoffDelay = this.calculateBackoff(attempt, isRateLimitError);

          logger.warn('Request failed, retrying', {
            domain,
            attempt: attempt + 1,
            maxRetries: this.config.maxRetries,
            backoffDelay,
            error: lastError.message,
          });

          await this.wait(backoffDelay);
        }
      }
    }

    logger.error('Request failed after max retries', {
      domain,
      maxRetries: this.config.maxRetries,
      error: lastError?.message,
    });

    throw lastError ?? new Error('Unknown error after retries');
  }

  /**
   * Check if error is a rate limit response
   */
  private isRateLimitError(error: unknown): boolean {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return (
        message.includes('429') ||
        message.includes('rate limit') ||
        message.includes('too many requests')
      );
    }
    return false;
  }

  /**
   * Calculate exponential backoff delay
   */
  private calculateBackoff(attempt: number, isRateLimitError: boolean): number {
    // Longer backoff for rate limit errors
    const multiplier = isRateLimitError ? 2 : 1;
    const exponentialDelay = this.config.baseBackoffMs * Math.pow(2, attempt);
    const jitter = Math.random() * 1000; // Add randomness

    return (exponentialDelay + jitter) * multiplier;
  }

  /**
   * Enforce requests per minute window limit
   */
  private async enforceWindowLimit(domain: string, tracker: DomainTracker): Promise<void> {
    const now = Date.now();

    // Reset window if expired
    if (now - tracker.windowStart >= this.windowDurationMs) {
      tracker.requestsInWindow = 0;
      tracker.windowStart = now;
      return;
    }

    // Check if window limit reached
    if (tracker.requestsInWindow >= this.config.requestsPerMinute) {
      const timeUntilReset = this.windowDurationMs - (now - tracker.windowStart);

      logger.info('Rate limit window reached, waiting', {
        domain,
        requestsInWindow: tracker.requestsInWindow,
        limit: this.config.requestsPerMinute,
        waitTimeMs: timeUntilReset,
      });

      await this.wait(timeUntilReset);

      // Reset window after waiting
      tracker.requestsInWindow = 0;
      tracker.windowStart = Date.now();
    }
  }

  /**
   * Enforce minimum delay between consecutive requests
   */
  private async enforceDelayBetweenRequests(domain: string, tracker: DomainTracker): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - tracker.lastRequestTime;

    if (timeSinceLastRequest < this.config.delayBetweenRequestsMs) {
      const delay = this.config.delayBetweenRequestsMs - timeSinceLastRequest;

      logger.debug('Enforcing delay between requests', {
        domain,
        delayMs: delay,
      });

      await this.wait(delay);
    }
  }

  /**
   * Get or create tracker for domain
   */
  private getOrCreateTracker(domain: string): DomainTracker {
    let tracker = this.domainTrackers.get(domain);

    if (!tracker) {
      tracker = {
        lastRequestTime: 0,
        requestsInWindow: 0,
        windowStart: Date.now(),
        pendingRequests: 0,
      };
      this.domainTrackers.set(domain, tracker);
    }

    return tracker;
  }

  /**
   * Wait for specified milliseconds
   */
  private wait(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get statistics for a domain
   */
  getDomainStats(domain: string): {
    requestsInWindow: number;
    pendingRequests: number;
    timeSinceLastRequest: number;
  } | null {
    const tracker = this.domainTrackers.get(domain);

    if (!tracker) {
      return null;
    }

    return {
      requestsInWindow: tracker.requestsInWindow,
      pendingRequests: tracker.pendingRequests,
      timeSinceLastRequest: Date.now() - tracker.lastRequestTime,
    };
  }

  /**
   * Get statistics for all tracked domains
   */
  getAllStats(): Map<string, {
    requestsInWindow: number;
    pendingRequests: number;
    timeSinceLastRequest: number;
  }> {
    const stats = new Map<string, {
      requestsInWindow: number;
      pendingRequests: number;
      timeSinceLastRequest: number;
    }>();

    for (const [domain, tracker] of this.domainTrackers.entries()) {
      stats.set(domain, {
        requestsInWindow: tracker.requestsInWindow,
        pendingRequests: tracker.pendingRequests,
        timeSinceLastRequest: Date.now() - tracker.lastRequestTime,
      });
    }

    return stats;
  }

  /**
   * Reset rate limiter for a specific domain
   */
  resetDomain(domain: string): void {
    this.domainTrackers.delete(domain);
    logger.info('Reset rate limiter for domain', { domain });
  }

  /**
   * Reset all rate limiters
   */
  resetAll(): void {
    this.domainTrackers.clear();
    logger.info('Reset all rate limiters');
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<RateLimitConfig>): void {
    this.config = {
      ...this.config,
      ...config,
    };
    logger.info('Updated rate limiter config', { config: this.config });
  }
}

// Export singleton instance
export const globalRateLimiter = new RateLimiter();
