/**
 * Comprehensive TypeScript type definitions for MLS-equivalent listing data
 * Strict mode enabled - zero tolerance for type safety violations
 */

import { z } from 'zod';

/**
 * Property status in the sales pipeline
 */
export type PropertyStatus =
  | 'Active'
  | 'Pending'
  | 'Sold'
  | 'Contingent'
  | 'Coming Soon'
  | 'Off Market'
  | 'Withdrawn'
  | 'Expired';

/**
 * Property type classification
 */
export type PropertyType =
  | 'Single Family'
  | 'Condo'
  | 'Townhouse'
  | 'Multi-Family'
  | 'Land'
  | 'Commercial'
  | 'Mobile/Manufactured'
  | 'Apartment';

/**
 * Geographic coordinates
 */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

/**
 * Location-based scoring data
 */
export interface LocationScores {
  walkScore?: number;
  transitScore?: number;
  bikeScore?: number;
  schoolRating?: number;
  crimeIndex?: number;
}

/**
 * School district information
 */
export interface SchoolDistrict {
  name: string;
  elementary?: string;
  middle?: string;
  high?: string;
  districtRating?: number;
}

/**
 * Complete location data
 */
export interface LocationData {
  address: string;
  city: string;
  state: string;
  zipCode: string;
  county: string;
  neighborhood?: string;
  subdivision?: string;
  schoolDistrict?: SchoolDistrict;
  coordinates?: Coordinates;
  locationScores?: LocationScores;
}

/**
 * Individual room information
 */
export interface Room {
  type: string;
  level: string;
  dimensions?: string;
  description?: string;
}

/**
 * Property features and amenities
 */
export interface PropertyFeatures {
  cooling?: string;
  heating?: string;
  flooring?: string[];
  appliances?: string[];
  parking?: string;
  garage?: string;
  basement?: string;
  fireplace?: boolean;
  pool?: boolean;
  view?: string;
  waterfront?: boolean;
  amenities?: string[];
}

/**
 * Detailed property information
 */
export interface PropertyDetails {
  yearBuilt?: number;
  lotSize?: number;
  lotSizeUnit?: 'sqft' | 'acres';
  stories?: number;
  style?: string;
  construction?: string;
  foundation?: string;
  roof?: string;
  exterior?: string;
  features?: PropertyFeatures;
  rooms?: Room[];
}

/**
 * Financial and tax information
 */
export interface FinancialInfo {
  propertyTax?: number;
  taxYear?: number;
  assessedValue?: number;
  sev?: number; // State Equalized Value
  hoaFee?: number;
  hoaFeeFrequency?: 'monthly' | 'quarterly' | 'annually';
  specialAssessments?: number;
  utilities?: string[];
}

/**
 * Listing photo with metadata
 */
export interface Photo {
  url: string;
  cdnUrl?: string;
  caption?: string;
  order: number;
  width?: number;
  height?: number;
  isMain: boolean;
}

/**
 * Agent/Broker contact information
 */
export interface AgentInfo {
  name: string;
  phone?: string;
  email?: string;
  company: string;
  license?: string;
}

/**
 * Source metadata for tracking
 */
export interface SourceMetadata {
  sourceUrl: string;
  sourceBroker: string;
  scrapedAt: string; // ISO 8601 timestamp
  lastUpdated?: string; // ISO 8601 timestamp
  listingId?: string;
  mlsNumber?: string;
}

/**
 * Complete MLS-equivalent listing data
 */
export interface ListingData {
  // Core listing data
  price: number;
  status: PropertyStatus;
  propertyType: PropertyType;
  beds: number;
  baths: number;
  sqft?: number | undefined;
  daysOnMarket?: number | undefined;
  pricePerSqft?: number | undefined;

  // Location
  location: LocationData;

  // Detailed property information
  details?: PropertyDetails;

  // Financial
  financial?: FinancialInfo;

  // Media
  photos: Photo[];
  virtualTourUrl?: string;

  // Description
  description?: string;
  remarks?: string;

  // Agent/Contact
  agent?: AgentInfo;

  // Metadata
  source: SourceMetadata;
}

/**
 * Zod schemas for runtime validation
 */
export const CoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const LocationScoresSchema = z.object({
  walkScore: z.number().min(0).max(100).optional(),
  transitScore: z.number().min(0).max(100).optional(),
  bikeScore: z.number().min(0).max(100).optional(),
  schoolRating: z.number().min(0).max(10).optional(),
  crimeIndex: z.number().min(0).optional(),
});

export const SchoolDistrictSchema = z.object({
  name: z.string(),
  elementary: z.string().optional(),
  middle: z.string().optional(),
  high: z.string().optional(),
  districtRating: z.number().min(0).max(10).optional(),
});

export const LocationDataSchema = z.object({
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  zipCode: z.string().min(5),
  county: z.string().min(1),
  neighborhood: z.string().optional(),
  subdivision: z.string().optional(),
  schoolDistrict: SchoolDistrictSchema.optional(),
  coordinates: CoordinatesSchema.optional(),
  locationScores: LocationScoresSchema.optional(),
});

export const RoomSchema = z.object({
  type: z.string().min(1),
  level: z.string().min(1),
  dimensions: z.string().optional(),
  description: z.string().optional(),
});

export const PropertyFeaturesSchema = z.object({
  cooling: z.string().optional(),
  heating: z.string().optional(),
  flooring: z.array(z.string()).optional(),
  appliances: z.array(z.string()).optional(),
  parking: z.string().optional(),
  garage: z.string().optional(),
  basement: z.string().optional(),
  fireplace: z.boolean().optional(),
  pool: z.boolean().optional(),
  view: z.string().optional(),
  waterfront: z.boolean().optional(),
  amenities: z.array(z.string()).optional(),
});

export const PropertyDetailsSchema = z.object({
  yearBuilt: z.number().min(1800).max(2100).optional(),
  lotSize: z.number().positive().optional(),
  lotSizeUnit: z.enum(['sqft', 'acres']).optional(),
  stories: z.number().positive().optional(),
  style: z.string().optional(),
  construction: z.string().optional(),
  foundation: z.string().optional(),
  roof: z.string().optional(),
  exterior: z.string().optional(),
  features: PropertyFeaturesSchema.optional(),
  rooms: z.array(RoomSchema).optional(),
});

export const FinancialInfoSchema = z.object({
  propertyTax: z.number().nonnegative().optional(),
  taxYear: z.number().min(1900).max(2100).optional(),
  assessedValue: z.number().nonnegative().optional(),
  sev: z.number().nonnegative().optional(),
  hoaFee: z.number().nonnegative().optional(),
  hoaFeeFrequency: z.enum(['monthly', 'quarterly', 'annually']).optional(),
  specialAssessments: z.number().nonnegative().optional(),
  utilities: z.array(z.string()).optional(),
});

export const PhotoSchema = z.object({
  url: z.string().url(),
  cdnUrl: z.string().url().optional(),
  caption: z.string().optional(),
  order: z.number().nonnegative(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  isMain: z.boolean(),
});

export const AgentInfoSchema = z.object({
  name: z.string().min(1),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  company: z.string().min(1),
  license: z.string().optional(),
});

export const SourceMetadataSchema = z.object({
  sourceUrl: z.string().url(),
  sourceBroker: z.string().min(1),
  scrapedAt: z.string().datetime(),
  lastUpdated: z.string().datetime().optional(),
  listingId: z.string().optional(),
  mlsNumber: z.string().optional(),
});

export const PropertyStatusSchema = z.enum([
  'Active',
  'Pending',
  'Sold',
  'Contingent',
  'Coming Soon',
  'Off Market',
  'Withdrawn',
  'Expired',
]);

export const PropertyTypeSchema = z.enum([
  'Single Family',
  'Condo',
  'Townhouse',
  'Multi-Family',
  'Land',
  'Commercial',
  'Mobile/Manufactured',
  'Apartment',
]);

export const ListingDataSchema = z.object({
  price: z.number().positive(),
  status: PropertyStatusSchema,
  propertyType: PropertyTypeSchema,
  beds: z.number().nonnegative(),
  baths: z.number().nonnegative(),
  sqft: z.number().positive().optional(),
  daysOnMarket: z.number().nonnegative().optional(),
  pricePerSqft: z.number().positive().optional(),
  location: LocationDataSchema,
  details: PropertyDetailsSchema.optional(),
  financial: FinancialInfoSchema.optional(),
  photos: z.array(PhotoSchema),
  virtualTourUrl: z.string().url().optional(),
  description: z.string().optional(),
  remarks: z.string().optional(),
  agent: AgentInfoSchema.optional(),
  source: SourceMetadataSchema,
});

/**
 * Type guard to validate ListingData at runtime
 */
export function isValidListingData(data: unknown): data is ListingData {
  return ListingDataSchema.safeParse(data).success;
}

/**
 * Parse and validate listing data with detailed error reporting
 */
export function parseListingData(data: unknown): ListingData {
  return ListingDataSchema.parse(data) as ListingData;
}

/**
 * Simplified listing search result (subset of full listing)
 */
export interface ListingSearchResult {
  listingId: string;
  price: number;
  status: PropertyStatus;
  propertyType: PropertyType;
  beds: number;
  baths: number;
  sqft?: number;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  mainPhotoUrl?: string;
  daysOnMarket?: number;
  sourceUrl: string;
}

export const ListingSearchResultSchema = z.object({
  listingId: z.string().min(1),
  price: z.number().positive(),
  status: PropertyStatusSchema,
  propertyType: PropertyTypeSchema,
  beds: z.number().nonnegative(),
  baths: z.number().nonnegative(),
  sqft: z.number().positive().optional(),
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  zipCode: z.string().min(5),
  mainPhotoUrl: z.string().url().optional(),
  daysOnMarket: z.number().nonnegative().optional(),
  sourceUrl: z.string().url(),
});

/**
 * Open house information
 */
export interface OpenHouse {
  date: string; // ISO 8601 date
  startTime: string; // ISO 8601 datetime
  endTime: string; // ISO 8601 datetime
  description?: string;
}

export const OpenHouseSchema = z.object({
  date: z.string().min(1),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  description: z.string().optional(),
});

/**
 * Price history entry
 */
export interface PriceHistory {
  date: string; // ISO 8601 date
  price: number;
  event: 'Listed' | 'Price Change' | 'Sold' | 'Pending' | 'Withdrawn' | 'Expired';
  priceChange?: number;
  priceChangePercent?: number;
}

export const PriceHistorySchema = z.object({
  date: z.string().min(1),
  price: z.number().positive(),
  event: z.enum(['Listed', 'Price Change', 'Sold', 'Pending', 'Withdrawn', 'Expired']),
  priceChange: z.number().optional(),
  priceChangePercent: z.number().optional(),
});
