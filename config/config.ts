/**
 * Production-ready configuration with Zod validation
 * Type-safe environment variable loading with runtime validation
 */

import { z } from 'zod';
import { join } from 'path';

const configSchema = z.object({
  // Environment
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // API Keys
  GREATSCHOOLS_API_KEY: z.string().min(1).optional(),
  WALKSCORE_API_KEY: z.string().min(1).optional(),

  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  LOG_PATH: z.string().default('./logs/mcp-server.log'),

  // Cache Configuration
  CACHE_ACTIVE_LISTINGS_TTL: z.coerce.number().min(15).max(30).default(30),
  CACHE_CHECK_PERIOD: z.coerce.number().default(120),

  // Browser Pool Configuration
  MAX_BROWSERS: z.coerce.number().min(1).max(10).default(5),
  BROWSER_RETIRE_AFTER_PAGES: z.coerce.number().min(50).max(200).default(100),
  BROWSER_TIMEOUT: z.coerce.number().default(30000),

  // Rate Limiting
  RATE_LIMIT_DELAY_MS: z.coerce.number().min(1000).max(5000).default(2000),
  MAX_RETRIES: z.coerce.number().min(1).max(5).default(3),

  // Broker Pool Configuration
  BROKER_CONFIG_PATH: z.string().default('./config/broker-sources.json'),
  BROKERS_PER_QUERY: z.coerce.number().min(2).max(3).default(3),
  BROKER_REUSE_THRESHOLD_MINUTES: z.coerce.number().default(10),

  // Scraping Configuration
  STEALTH_MODE: z.string().transform(val => val === 'true').default('true'),
  MIN_RANDOM_DELAY: z.coerce.number().default(500),
  MAX_RANDOM_DELAY: z.coerce.number().default(2000),
  HEADLESS: z.string().transform(val => val === 'true').default('true'),

  // Data Storage
  SAVED_SEARCHES_PATH: z.string().default('./data/saved-searches.json'),
  CACHE_LOG_PATH: z.string().default('./cache-operations.log'),
});

// Parse and validate environment variables
const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('L Invalid configuration:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

// Export frozen config (immutable)
export const config = Object.freeze(parsed.data);

// Type export for use in other files
export type Config = z.infer<typeof configSchema>;

// Helper to get absolute paths
export function getAbsolutePath(relativePath: string): string {
  if (relativePath.startsWith('/')) {
    return relativePath;
  }
  return join(process.cwd(), relativePath);
}

// Helper to check if API keys are configured
export function hasGreatSchoolsAPI(): boolean {
  return !!config.GREATSCHOOLS_API_KEY && config.GREATSCHOOLS_API_KEY.length > 0;
}

export function hasWalkScoreAPI(): boolean {
  return !!config.WALKSCORE_API_KEY && config.WALKSCORE_API_KEY.length > 0;
}

// Validate that critical paths exist or can be created
export async function validateConfig(): Promise<void> {
  const fs = await import('fs/promises');
  const { dirname } = await import('path');

  // Ensure log directory exists
  const logDir = dirname(getAbsolutePath(config.LOG_PATH));
  await fs.mkdir(logDir, { recursive: true });

  // Ensure data directory exists
  const dataDir = dirname(getAbsolutePath(config.SAVED_SEARCHES_PATH));
  await fs.mkdir(dataDir, { recursive: true });

  // Ensure cache log directory exists
  const cacheLogDir = dirname(getAbsolutePath(config.CACHE_LOG_PATH));
  await fs.mkdir(cacheLogDir, { recursive: true });

  // Warn if API keys are missing
  if (!hasGreatSchoolsAPI()) {
    console.warn('   GREATSCHOOLS_API_KEY not configured - school data will be unavailable');
  }

  if (!hasWalkScoreAPI()) {
    console.warn('   WALKSCORE_API_KEY not configured - walk/transit/bike scores will be unavailable');
  }
}
