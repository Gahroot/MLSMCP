/**
 * Type definitions for scraper infrastructure
 */

import { z } from 'zod';
import type { Browser, Page } from 'playwright';

/**
 * Browser configuration for Playwright
 */
export interface BrowserConfig {
  headless: boolean;
  userAgent?: string;
  viewport?: {
    width: number;
    height: number;
  };
  timeout?: number;
}

/**
 * Broker source configuration
 */
export interface BrokerSource {
  id: string;
  name: string;
  baseUrl: string;
  searchUrl: string;
  listingUrlPattern: RegExp;
  enabled: boolean;
  rateLimit: number; // Requests per minute
  selectors: BrokerSelectors;
  customHeaders?: Record<string, string>;
}

/**
 * CSS selectors for broker-specific scraping
 */
export interface BrokerSelectors {
  listingCard: string;
  price: string;
  address: string;
  beds: string;
  baths: string;
  sqft: string;
  photo: string;
  detailsUrl: string;
  nextPage?: string;
  propertyType?: string;
  status?: string;
}

/**
 * Search parameters for property queries
 */
export interface SearchParams {
  city?: string;
  state?: string;
  zipCode?: string;
  minPrice?: number;
  maxPrice?: number;
  beds?: number;
  baths?: number;
  propertyType?: string;
  status?: string;
  radius?: number; // miles
}

/**
 * Scraper result with metadata
 */
export interface ScraperResult<T> {
  success: boolean;
  data?: T;
  error?: ScraperError;
  metadata: {
    duration: number; // milliseconds
    broker: string;
    timestamp: string;
    retries?: number;
  };
}

/**
 * Scraper error types
 */
export type ScraperErrorType =
  | 'NETWORK_ERROR'
  | 'PARSE_ERROR'
  | 'SELECTOR_ERROR'
  | 'RATE_LIMIT'
  | 'CAPTCHA_DETECTED'
  | 'AUTH_REQUIRED'
  | 'TIMEOUT'
  | 'UNKNOWN';

/**
 * Structured scraper error
 */
export interface ScraperError {
  type: ScraperErrorType;
  message: string;
  broker?: string;
  url?: string;
  stack?: string;
}

/**
 * Browser pool item
 */
export interface BrowserPoolItem {
  browser: Browser;
  inUse: boolean;
  lastUsed: number;
  createdAt: number;
}

/**
 * Page context for scraping
 */
export interface PageContext {
  page: Page;
  broker: BrokerSource;
  releaseCallback: () => Promise<void>;
}

/**
 * Zod schemas for validation
 */
export const BrowserConfigSchema = z.object({
  headless: z.boolean(),
  userAgent: z.string().optional(),
  viewport: z
    .object({
      width: z.number().positive(),
      height: z.number().positive(),
    })
    .optional(),
  timeout: z.number().positive().optional(),
});

export const BrokerSelectorsSchema = z.object({
  listingCard: z.string().min(1),
  price: z.string().min(1),
  address: z.string().min(1),
  beds: z.string().min(1),
  baths: z.string().min(1),
  sqft: z.string().min(1),
  photo: z.string().min(1),
  detailsUrl: z.string().min(1),
  nextPage: z.string().optional(),
  propertyType: z.string().optional(),
  status: z.string().optional(),
});

export const BrokerSourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  baseUrl: z.string().url(),
  searchUrl: z.string().url(),
  listingUrlPattern: z.instanceof(RegExp),
  enabled: z.boolean(),
  rateLimit: z.number().positive(),
  selectors: BrokerSelectorsSchema,
  customHeaders: z.record(z.string()).optional(),
});

export const SearchParamsSchema = z.object({
  city: z.string().optional(),
  state: z.string().length(2).optional(),
  zipCode: z.string().optional(),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  propertyType: z.string().optional(),
  status: z.string().optional(),
  radius: z.number().positive().optional(),
});

export const ScraperErrorSchema = z.object({
  type: z.enum([
    'NETWORK_ERROR',
    'PARSE_ERROR',
    'SELECTOR_ERROR',
    'RATE_LIMIT',
    'CAPTCHA_DETECTED',
    'AUTH_REQUIRED',
    'TIMEOUT',
    'UNKNOWN',
  ]),
  message: z.string().min(1),
  broker: z.string().optional(),
  url: z.string().url().optional(),
  stack: z.string().optional(),
});
