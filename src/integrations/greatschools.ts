/**
 * GreatSchools API Integration
 * Strict TypeScript 5.9+ with zero tolerance for type violations
 * Rate limit: 10 requests/second sustained
 * Cache TTL: 24 hours
 */

import axios, { type AxiosError, type AxiosInstance } from 'axios';
import { z } from 'zod';
import type { CacheManager } from '../cache/cache-manager.js';
import { RateLimitError, NetworkError, ParseError } from '../utils/errors.js';

const GREATSCHOOLS_BASE_URL = 'https://gs-api.greatschools.org/schools';
const RATE_LIMIT_DELAY_MS = 100; // 10 req/sec = 100ms between requests
const REQUEST_TIMEOUT_MS = 10000;

/**
 * School rating band from GreatSchools (1-10 scale)
 */
export const GreatSchoolsRatingSchema = z.number().min(1).max(10).nullable();

/**
 * Individual school details from API
 */
export const GreatSchoolSchema = z.object({
  id: z.string(),
  name: z.string(),
  rating: GreatSchoolsRatingSchema,
  gradeRange: z.string().optional(),
  type: z.enum(['public', 'private', 'charter']).optional(),
  distance: z.number().optional(),
  address: z.object({
    street: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zip: z.string().optional(),
  }).optional(),
  enrollment: z.number().optional(),
  url: z.string().url().optional(),
});

export type GreatSchool = z.infer<typeof GreatSchoolSchema>;

/**
 * Nearby schools response
 */
export const NearbySchoolsResponseSchema = z.object({
  schools: z.array(GreatSchoolSchema),
  totalCount: z.number(),
});

export type NearbySchoolsResponse = z.infer<typeof NearbySchoolsResponseSchema>;

/**
 * School search parameters
 */
export interface SchoolSearchParams {
  latitude: number;
  longitude: number;
  radius?: number; // miles, default 5
  limit?: number; // max results, default 10
  schoolType?: 'public' | 'private' | 'charter';
  gradeLevel?: 'elementary' | 'middle' | 'high';
}

/**
 * Aggregated school information for a location
 */
export interface SchoolInfo {
  elementary: GreatSchool[];
  middle: GreatSchool[];
  high: GreatSchool[];
  averageRating: number | null;
  totalSchools: number;
}

/**
 * GreatSchools API client with rate limiting and caching
 */
export class GreatSchoolsClient {
  private readonly apiKey: string | null;
  private readonly client: AxiosInstance;
  private readonly cache: CacheManager;
  private lastRequestTime = 0;
  private readonly enabled: boolean;

  constructor(cache: CacheManager, apiKey?: string) {
    this.apiKey = apiKey ?? process.env.GREATSCHOOLS_API_KEY ?? null;
    this.enabled = this.apiKey !== null;
    this.cache = cache;

    this.client = axios.create({
      baseURL: GREATSCHOOLS_BASE_URL,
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
   * Rate limit enforcement - ensure 10 req/sec max
   */
  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    if (timeSinceLastRequest < RATE_LIMIT_DELAY_MS) {
      const delayNeeded = RATE_LIMIT_DELAY_MS - timeSinceLastRequest;
      await new Promise((resolve) => setTimeout(resolve, delayNeeded));
    }

    this.lastRequestTime = Date.now();
  }

  /**
   * Generate cache key for school search
   */
  private getCacheKey(params: SchoolSearchParams): string {
    return `schools:${params.latitude.toFixed(4)}:${params.longitude.toFixed(4)}:${params.radius ?? 5}:${params.limit ?? 10}:${params.schoolType ?? 'all'}:${params.gradeLevel ?? 'all'}`;
  }

  /**
   * Search for nearby schools
   * Returns cached data if available, otherwise fetches from API
   */
  public async searchNearbySchools(
    params: SchoolSearchParams
  ): Promise<NearbySchoolsResponse> {
    if (!this.enabled) {
      return { schools: [], totalCount: 0 };
    }

    const cacheKey = this.getCacheKey(params);

    // Check cache first
    const cached = this.cache.get<NearbySchoolsResponse>('schools', cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    // Enforce rate limit
    await this.enforceRateLimit();

    try {
      const response = await this.client.get('/nearby', {
        params: {
          lat: params.latitude,
          lon: params.longitude,
          radius: params.radius ?? 5,
          limit: params.limit ?? 10,
          ...(params.schoolType && { schoolType: params.schoolType }),
          ...(params.gradeLevel && { gradeLevel: params.gradeLevel }),
        },
        headers: {
          'x-api-key': this.apiKey,
        },
      });

      const parsed = NearbySchoolsResponseSchema.parse(response.data);

      // Cache for 24 hours
      this.cache.set('schools', cacheKey, parsed);

      return parsed;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        return this.handleAxiosError(error);
      }

      if (error instanceof z.ZodError) {
        throw new ParseError('Invalid response from GreatSchools API', {
          errors: error.errors,
        });
      }

      throw new NetworkError('Unexpected error from GreatSchools API', {
        error: String(error),
      });
    }
  }

  /**
   * Get aggregated school information for a location
   * Categorizes schools by level and calculates average rating
   */
  public async getSchoolInfo(
    latitude: number,
    longitude: number,
    radius = 5
  ): Promise<SchoolInfo> {
    if (!this.enabled) {
      return {
        elementary: [],
        middle: [],
        high: [],
        averageRating: null,
        totalSchools: 0,
      };
    }

    const response = await this.searchNearbySchools({
      latitude,
      longitude,
      radius,
      limit: 50, // Get more schools for better coverage
    });

    const elementary: GreatSchool[] = [];
    const middle: GreatSchool[] = [];
    const high: GreatSchool[] = [];

    for (const school of response.schools) {
      const gradeRange = school.gradeRange?.toLowerCase() ?? '';

      if (gradeRange.includes('k-') || gradeRange.includes('pk-') || gradeRange.includes('elementary')) {
        elementary.push(school);
      } else if (gradeRange.includes('middle') || gradeRange.includes('6-8') || gradeRange.includes('7-8')) {
        middle.push(school);
      } else if (gradeRange.includes('high') || gradeRange.includes('9-12') || gradeRange.includes('10-12')) {
        high.push(school);
      }
    }

    // Calculate average rating from schools with ratings
    const schoolsWithRatings = response.schools.filter((s) => s.rating !== null);
    const averageRating =
      schoolsWithRatings.length > 0
        ? schoolsWithRatings.reduce((sum, s) => sum + (s.rating ?? 0), 0) / schoolsWithRatings.length
        : null;

    return {
      elementary,
      middle,
      high,
      averageRating,
      totalSchools: response.schools.length,
    };
  }

  /**
   * Get school by specific ID
   */
  public async getSchoolById(schoolId: string): Promise<GreatSchool | null> {
    if (!this.enabled) {
      return null;
    }

    const cacheKey = `school:${schoolId}`;

    // Check cache
    const cached = this.cache.get<GreatSchool>('schools', cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    await this.enforceRateLimit();

    try {
      const response = await this.client.get(`/${schoolId}`, {
        headers: {
          'x-api-key': this.apiKey,
        },
      });

      const parsed = GreatSchoolSchema.parse(response.data);

      this.cache.set('schools', cacheKey, parsed);

      return parsed;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          return null;
        }
        return this.handleAxiosError(error);
      }

      if (error instanceof z.ZodError) {
        throw new ParseError('Invalid school data from GreatSchools API', {
          errors: error.errors,
        });
      }

      throw new NetworkError('Unexpected error fetching school', {
        error: String(error),
        schoolId,
      });
    }
  }

  /**
   * Handle Axios errors with proper error types
   */
  private handleAxiosError(error: AxiosError): never {
    if (error.response) {
      const status = error.response.status;

      if (status === 429) {
        throw new RateLimitError('GreatSchools API rate limit exceeded', {
          status,
        });
      }

      if (status >= 500) {
        throw new NetworkError('GreatSchools API server error', {
          status,
          data: error.response.data,
        });
      }

      throw new NetworkError('GreatSchools API request failed', {
        status,
        data: error.response.data,
      });
    }

    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      throw new NetworkError('GreatSchools API request timeout', {
        code: error.code,
      });
    }

    throw new NetworkError('GreatSchools API network error', {
      message: error.message,
      code: error.code,
    });
  }
}

/**
 * Create GreatSchools client instance
 */
export function createGreatSchoolsClient(
  cache: CacheManager,
  apiKey?: string
): GreatSchoolsClient {
  return new GreatSchoolsClient(cache, apiKey);
}
