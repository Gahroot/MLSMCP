/**
 * WalkScore API Integration
 * Strict TypeScript 5.9+ with zero tolerance for type violations
 * Cache TTL: 7 days (location-based scores are stable)
 */

import axios, { type AxiosError, type AxiosInstance } from 'axios';
import { z } from 'zod';
import type { CacheManager } from '../cache/cache-manager.js';
import { NetworkError, ParseError } from '../utils/errors.js';

const WALKSCORE_BASE_URL = 'https://api.walkscore.com';
const REQUEST_TIMEOUT_MS = 10000;

/**
 * Walk Score status codes
 */
export const WalkScoreStatusSchema = z.number().refine(
  (val) => val === 1 || val === 2 || val === 30 || val === 31 || val === 40 || val === 41 || val === 42,
  { message: 'Invalid WalkScore status code' }
);

/**
 * Individual score (0-100 or null if unavailable)
 */
export const ScoreSchema = z.number().min(0).max(100).nullable();

/**
 * WalkScore API response
 */
export const WalkScoreResponseSchema = z.object({
  status: WalkScoreStatusSchema,
  walkscore: ScoreSchema,
  description: z.string().optional(),
  updated: z.string().optional(),
  logo_url: z.string().url().optional(),
  more_info_icon: z.string().url().optional(),
  more_info_link: z.string().url().optional(),
  ws_link: z.string().url().optional(),
  help_link: z.string().url().optional(),
  snapped_lat: z.number().optional(),
  snapped_lon: z.number().optional(),
  // Transit and bike scores (if requested)
  transit: z.object({
    score: ScoreSchema,
    description: z.string().optional(),
    summary: z.string().optional(),
  }).optional(),
  bike: z.object({
    score: ScoreSchema,
    description: z.string().optional(),
  }).optional(),
});

export type WalkScoreResponse = z.infer<typeof WalkScoreResponseSchema>;

/**
 * Simplified location scores for property listings
 */
export interface LocationScores {
  walkScore: number | null;
  transitScore: number | null;
  bikeScore: number | null;
  walkDescription: string | undefined;
  transitDescription: string | undefined;
  bikeDescription: string | undefined;
  updatedAt: string | undefined;
}

/**
 * WalkScore search parameters
 */
export interface WalkScoreParams {
  address: string;
  latitude: number;
  longitude: number;
  includeTransit?: boolean;
  includeBike?: boolean;
}

/**
 * WalkScore API client with caching and graceful fallbacks
 */
export class WalkScoreClient {
  private readonly apiKey: string | null;
  private readonly client: AxiosInstance;
  private readonly cache: CacheManager;
  private readonly enabled: boolean;

  constructor(cache: CacheManager, apiKey?: string) {
    this.apiKey = apiKey ?? process.env.WALKSCORE_API_KEY ?? null;
    this.enabled = this.apiKey !== null;
    this.cache = cache;

    this.client = axios.create({
      baseURL: WALKSCORE_BASE_URL,
      timeout: REQUEST_TIMEOUT_MS,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Check if API is enabled (has API key)
   */
  public isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Generate cache key for location scores
   */
  private getCacheKey(latitude: number, longitude: number): string {
    return `walkscore:${latitude.toFixed(6)}:${longitude.toFixed(6)}`;
  }

  /**
   * Get Walk Score, Transit Score, and Bike Score for a location
   * Returns cached data if available, otherwise fetches from API
   */
  public async getScores(params: WalkScoreParams): Promise<LocationScores> {
    if (!this.enabled) {
      return {
        walkScore: null,
        transitScore: null,
        bikeScore: null,
        walkDescription: undefined,
        transitDescription: undefined,
        bikeDescription: undefined,
        updatedAt: undefined,
      };
    }

    const cacheKey = this.getCacheKey(params.latitude, params.longitude);

    // Check cache first
    const cached = this.cache.get<LocationScores>('walkScores', cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const response = await this.client.get('/score', {
        params: {
          format: 'json',
          address: params.address,
          lat: params.latitude,
          lon: params.longitude,
          transit: params.includeTransit ? 1 : 0,
          bike: params.includeBike ? 1 : 0,
          wsapikey: this.apiKey,
        },
      });

      const parsed = WalkScoreResponseSchema.parse(response.data);

      // Map API response to simplified format
      const scores: LocationScores = {
        walkScore: parsed.walkscore,
        transitScore: parsed.transit?.score ?? null,
        bikeScore: parsed.bike?.score ?? null,
        walkDescription: parsed.description,
        transitDescription: parsed.transit?.description,
        bikeDescription: parsed.bike?.description,
        updatedAt: parsed.updated,
      };

      // Cache for 7 days
      this.cache.set('walkScores', cacheKey, scores);

      return scores;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        return this.handleAxiosError(error, params);
      }

      if (error instanceof z.ZodError) {
        throw new ParseError('Invalid response from WalkScore API', {
          errors: error.errors,
        });
      }

      throw new NetworkError('Unexpected error from WalkScore API', {
        error: String(error),
      });
    }
  }

  /**
   * Get all scores (walk, transit, bike) for a location
   */
  public async getAllScores(
    address: string,
    latitude: number,
    longitude: number
  ): Promise<LocationScores> {
    return this.getScores({
      address,
      latitude,
      longitude,
      includeTransit: true,
      includeBike: true,
    });
  }

  /**
   * Get only Walk Score (no transit or bike)
   */
  public async getWalkScoreOnly(
    address: string,
    latitude: number,
    longitude: number
  ): Promise<number | null> {
    const scores = await this.getScores({
      address,
      latitude,
      longitude,
      includeTransit: false,
      includeBike: false,
    });

    return scores.walkScore;
  }

  /**
   * Interpret Walk Score value into human-readable category
   */
  public static interpretWalkScore(score: number | null): string {
    if (score === null) {
      return 'Unavailable';
    }

    if (score >= 90) {
      return "Walker's Paradise";
    }

    if (score >= 70) {
      return 'Very Walkable';
    }

    if (score >= 50) {
      return 'Somewhat Walkable';
    }

    if (score >= 25) {
      return 'Car-Dependent';
    }

    return 'Very Car-Dependent';
  }

  /**
   * Interpret Transit Score value into human-readable category
   */
  public static interpretTransitScore(score: number | null): string {
    if (score === null) {
      return 'Unavailable';
    }

    if (score >= 90) {
      return "Rider's Paradise";
    }

    if (score >= 70) {
      return 'Excellent Transit';
    }

    if (score >= 50) {
      return 'Good Transit';
    }

    if (score >= 25) {
      return 'Some Transit';
    }

    return 'Minimal Transit';
  }

  /**
   * Interpret Bike Score value into human-readable category
   */
  public static interpretBikeScore(score: number | null): string {
    if (score === null) {
      return 'Unavailable';
    }

    if (score >= 90) {
      return "Biker's Paradise";
    }

    if (score >= 70) {
      return 'Very Bikeable';
    }

    if (score >= 50) {
      return 'Bikeable';
    }

    return 'Somewhat Bikeable';
  }

  /**
   * Handle Axios errors with proper error types and graceful fallbacks
   */
  private handleAxiosError(error: AxiosError, params: WalkScoreParams): LocationScores {
    // Graceful fallback - return unavailable scores instead of throwing
    // Log error for monitoring but don't fail the entire request

    if (error.response) {
      const status = error.response.status;

      // Rate limit or server errors - return unavailable
      if (status === 429 || status >= 500) {
        return {
          walkScore: null,
          transitScore: null,
          bikeScore: null,
          walkDescription: undefined,
          transitDescription: undefined,
          bikeDescription: undefined,
          updatedAt: undefined,
        };
      }

      // Invalid location or other client errors
      if (status >= 400) {
        return {
          walkScore: null,
          transitScore: null,
          bikeScore: null,
          walkDescription: undefined,
          transitDescription: undefined,
          bikeDescription: undefined,
          updatedAt: undefined,
        };
      }
    }

    // Network errors - return unavailable
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return {
        walkScore: null,
        transitScore: null,
        bikeScore: null,
        walkDescription: undefined,
        transitDescription: undefined,
        bikeDescription: undefined,
        updatedAt: undefined,
      };
    }

    // Any other error - return unavailable
    return {
      walkScore: null,
      transitScore: null,
      bikeScore: null,
      walkDescription: undefined,
      transitDescription: undefined,
      bikeDescription: undefined,
      updatedAt: undefined,
    };
  }
}

/**
 * Create WalkScore client instance
 */
export function createWalkScoreClient(
  cache: CacheManager,
  apiKey?: string
): WalkScoreClient {
  return new WalkScoreClient(cache, apiKey);
}
