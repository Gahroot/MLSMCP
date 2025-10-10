// Core MLS Listing Types
export type PropertyType = 'house' | 'condo' | 'land' | 'townhouse' | 'multifamily' | 'commercial';
export type ListingStatus = 'active' | 'pending' | 'sold' | 'off-market';

export interface Listing {
  listingId: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  price: number;
  beds: number;
  baths: number;
  sqft: number;
  propertyType: PropertyType;
  status: ListingStatus;
  listDate: string; // ISO format
  latitude: number;
  longitude: number;
  photos?: string[];
  description?: string;
}

// Saved Search Types
export interface SavedSearch {
  id: string;
  userId: string;
  name: string;
  criteria: SearchCriteria;
  createdAt: string; // ISO format
  lastChecked?: string; // ISO format
  frequency?: 'daily' | 'weekly' | 'instant';
}

export interface SearchCriteria {
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  beds?: number;
  baths?: number;
  propertyType?: PropertyType;
  status?: ListingStatus;
  polygon?: Coordinate[];
  radius?: {
    center: Coordinate;
    miles: number;
  };
}

// Geospatial Types
export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface Amenity {
  name: string;
  type: 'school' | 'grocery' | 'park' | 'transit' | 'hospital' | 'restaurant';
  location: Coordinate;
  distance: number; // miles
  rating?: number;
}

export interface CommuteTime {
  destination: string;
  location: Coordinate;
  driveTime: number; // minutes
  distance: number; // miles
}

// Storage Types
export interface SavedSearchStorage {
  searches: SavedSearch[];
  version: string;
}
