/**
 * Type definitions for caching infrastructure
 */

import { z } from 'zod';

/**
 * Cache configuration
 */
export interface CacheConfig {
  stdTTL: number; // Standard time to live in seconds
  checkperiod: number; // Automatic delete check period in seconds
  useClones: boolean; // Clone cached data on get
  deleteOnExpire: boolean;
  maxKeys?: number; // Maximum number of keys to store
}

/**
 * Cache key types for different data categories
 */
export type CacheKeyType =
  | 'listing'
  | 'search'
  | 'broker'
  | 'location'
  | 'scores';

/**
 * Cache entry metadata
 */
export interface CacheMetadata {
  key: string;
  type: CacheKeyType;
  createdAt: number;
  expiresAt: number;
  hits: number;
  size?: number; // Size in bytes
}

/**
 * Cache statistics
 */
export interface CacheStats {
  keys: number;
  hits: number;
  misses: number;
  ksize: number;
  vsize: number;
}

/**
 * Cache operation result
 */
export interface CacheResult<T> {
  hit: boolean;
  data?: T;
  metadata?: CacheMetadata;
}

/**
 * Zod schemas for validation
 */
export const CacheConfigSchema = z.object({
  stdTTL: z.number().positive(),
  checkperiod: z.number().positive(),
  useClones: z.boolean(),
  deleteOnExpire: z.boolean(),
  maxKeys: z.number().positive().optional(),
});

export const CacheKeyTypeSchema = z.enum([
  'listing',
  'search',
  'broker',
  'location',
  'scores',
]);

export const CacheMetadataSchema = z.object({
  key: z.string().min(1),
  type: CacheKeyTypeSchema,
  createdAt: z.number().positive(),
  expiresAt: z.number().positive(),
  hits: z.number().nonnegative(),
  size: z.number().nonnegative().optional(),
});

export const CacheStatsSchema = z.object({
  keys: z.number().nonnegative(),
  hits: z.number().nonnegative(),
  misses: z.number().nonnegative(),
  ksize: z.number().nonnegative(),
  vsize: z.number().nonnegative(),
});
