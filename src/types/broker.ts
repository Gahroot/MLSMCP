/**
 * Broker and Scraper Type Definitions
 */

import { z } from 'zod';

export type BrokerType = 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom';

export interface BrokerSource {
  readonly id: string;
  readonly name: string;
  readonly type: BrokerType;
  readonly baseUrl: string;
  readonly searchPath: string;
  readonly detailsPathTemplate: string;
  readonly coverage: readonly {
    readonly city: string;
    readonly state: string;
  }[];
  readonly priority: number;
  readonly features: readonly BrokerFeature[];
  readonly rateLimit: RateLimit;
}

export type BrokerFeature =
  | 'search'
  | 'details'
  | 'photos'
  | 'virtual-tours'
  | 'market-stats'
  | 'school-data'
  | 'comps';

export interface RateLimit {
  readonly requestsPerMinute: number;
  readonly cooldownMs: number;
  readonly maxConcurrent: number;
}

export interface ScraperConfig {
  readonly headless: boolean;
  readonly userAgent?: string;
  readonly timeout: number;
  readonly retries: number;
  readonly cacheTTL: number;
  readonly proxyUrl?: string;
}

export interface ScrapeResult<T> {
  readonly success: boolean;
  readonly data?: T;
  readonly error?: ScrapeError;
  readonly cached: boolean;
  readonly scrapedAt: string;
  readonly brokerSource: string;
}

export interface ScrapeError {
  readonly code: ScrapeErrorCode;
  readonly message: string;
  readonly brokerUrl?: string;
  readonly retryable: boolean;
}

export type ScrapeErrorCode =
  | 'TIMEOUT'
  | 'BLOCKED'
  | 'NOT_FOUND'
  | 'PARSE_ERROR'
  | 'NETWORK_ERROR'
  | 'RATE_LIMIT'
  | 'INVALID_RESPONSE'
  | 'CAPTCHA_DETECTED';

export function isScrapeErrorCode(code: string): code is ScrapeErrorCode {
  return [
    'TIMEOUT', 'BLOCKED', 'NOT_FOUND', 'PARSE_ERROR',
    'NETWORK_ERROR', 'RATE_LIMIT', 'INVALID_RESPONSE', 'CAPTCHA_DETECTED'
  ].includes(code);
}

/**
 * Zod Schemas for runtime validation
 */
export const BrokerTypeSchema = z.enum(['idx-broker', 'showcase-idx', 'diverse-solutions', 'custom']);

export const BrokerFeatureSchema = z.enum([
  'search',
  'details',
  'photos',
  'virtual-tours',
  'market-stats',
  'school-data',
  'comps'
]);

export const RateLimitSchema = z.object({
  requestsPerMinute: z.number().positive(),
  cooldownMs: z.number().nonnegative(),
  maxConcurrent: z.number().positive()
});

export const BrokerSourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: BrokerTypeSchema,
  baseUrl: z.string().url(),
  searchPath: z.string().min(1),
  detailsPathTemplate: z.string().min(1),
  coverage: z.array(z.object({
    city: z.string().min(1),
    state: z.string().length(2)
  })).readonly(),
  priority: z.number().min(1).max(10),
  features: z.array(BrokerFeatureSchema).readonly(),
  rateLimit: RateLimitSchema
});

export const ScraperConfigSchema = z.object({
  headless: z.boolean(),
  userAgent: z.string().optional(),
  timeout: z.number().positive(),
  retries: z.number().nonnegative(),
  cacheTTL: z.number().positive(),
  proxyUrl: z.string().url().optional()
});

export const ScrapeErrorCodeSchema = z.enum([
  'TIMEOUT',
  'BLOCKED',
  'NOT_FOUND',
  'PARSE_ERROR',
  'NETWORK_ERROR',
  'RATE_LIMIT',
  'INVALID_RESPONSE',
  'CAPTCHA_DETECTED'
]);

export const ScrapeErrorSchema = z.object({
  code: ScrapeErrorCodeSchema,
  message: z.string().min(1),
  brokerUrl: z.string().url().optional(),
  retryable: z.boolean()
});

export const ScrapeResultSchema = <T extends z.ZodTypeAny>(dataSchema: T) => z.object({
  success: z.boolean(),
  data: dataSchema.optional(),
  error: ScrapeErrorSchema.optional(),
  cached: z.boolean(),
  scrapedAt: z.string().datetime(),
  brokerSource: z.string().min(1)
});

/**
 * Type guards for runtime validation
 */
export function isValidBrokerSource(data: unknown): data is BrokerSource {
  return BrokerSourceSchema.safeParse(data).success;
}

export function isValidScraperConfig(data: unknown): data is ScraperConfig {
  return ScraperConfigSchema.safeParse(data).success;
}
