/**
 * Test Fixtures - Mock Listing Data
 */

import type { ListingData, ListingSearchResult } from '../../src/types/listing';

export const mockListingData: ListingData = {
  price: 525000,
  status: 'Active',
  propertyType: 'Single Family',
  beds: 4,
  baths: 2.5,
  sqft: 2400,
  daysOnMarket: 15,
  pricePerSqft: 218.75,
  location: {
    address: '123 Main Street',
    city: 'Birmingham',
    state: 'MI',
    zipCode: '48009',
    county: 'Oakland',
    neighborhood: 'Downtown',
    subdivision: 'Maple Heights',
    coordinates: {
      latitude: 42.5467,
      longitude: -83.2115
    },
    locationScores: {
      walkScore: 78,
      transitScore: 62,
      bikeScore: 71,
      schoolRating: 8.5
    },
    schoolDistrict: {
      name: 'Birmingham Public Schools',
      elementary: 'Greenfield Elementary',
      middle: 'Derby Middle School',
      high: 'Birmingham High School',
      districtRating: 9
    }
  },
  details: {
    yearBuilt: 2005,
    lotSize: 0.25,
    lotSizeUnit: 'acres',
    stories: 2,
    style: 'Colonial',
    construction: 'Brick',
    foundation: 'Poured Concrete',
    roof: 'Asphalt Shingle',
    exterior: 'Brick/Vinyl Siding',
    features: {
      cooling: 'Central Air',
      heating: 'Forced Air Gas',
      flooring: ['Hardwood', 'Carpet', 'Tile'],
      appliances: ['Dishwasher', 'Refrigerator', 'Stove', 'Microwave'],
      parking: '2 Car Attached Garage',
      garage: 'Attached',
      basement: 'Full Finished',
      fireplace: true,
      pool: false,
      amenities: ['Deck', 'Patio', 'Fenced Yard']
    },
    rooms: [
      { type: 'Living Room', level: 'Main', dimensions: '18x15' },
      { type: 'Kitchen', level: 'Main', dimensions: '15x12' },
      { type: 'Master Bedroom', level: 'Upper', dimensions: '16x14' }
    ]
  },
  financial: {
    propertyTax: 8500,
    taxYear: 2024,
    assessedValue: 450000,
    sev: 225000,
    utilities: ['Electric', 'Gas', 'Water', 'Sewer']
  },
  photos: [
    {
      url: 'https://cdn.example.com/photo1.jpg',
      cdnUrl: 'https://cdn.example.com/photo1-opt.jpg',
      caption: 'Front Exterior',
      order: 0,
      width: 1920,
      height: 1080,
      isMain: true
    },
    {
      url: 'https://cdn.example.com/photo2.jpg',
      order: 1,
      isMain: false
    }
  ],
  virtualTourUrl: 'https://tour.example.com/123',
  description: 'Beautiful colonial home in the heart of Birmingham.',
  remarks: 'Move-in ready with updates throughout.',
  agent: {
    name: 'John Doe',
    phone: '248-555-0100',
    email: 'john.doe@realty.com',
    company: 'Premier Realty',
    license: 'MI-123456'
  },
  source: {
    sourceUrl: 'https://broker.example.com/listing/123',
    sourceBroker: 'Example Broker',
    scrapedAt: '2025-01-15T10:30:00Z',
    lastUpdated: '2025-01-15T10:30:00Z',
    listingId: 'listing-123',
    mlsNumber: 'MLS-456789'
  }
};

export const mockListingSearchResult: ListingSearchResult = {
  listingId: 'listing-123',
  price: 525000,
  status: 'Active',
  propertyType: 'Single Family',
  beds: 4,
  baths: 2.5,
  sqft: 2400,
  address: '123 Main Street',
  city: 'Birmingham',
  state: 'MI',
  zipCode: '48009',
  mainPhotoUrl: 'https://cdn.example.com/photo1.jpg',
  daysOnMarket: 15,
  sourceUrl: 'https://broker.example.com/listing/123'
};

export const mockListingMinimal: ListingData = {
  price: 299000,
  status: 'Pending',
  propertyType: 'Condo',
  beds: 2,
  baths: 2,
  location: {
    address: '456 Oak Ave Unit 3B',
    city: 'Royal Oak',
    state: 'MI',
    zipCode: '48067',
    county: 'Oakland'
  },
  photos: [],
  source: {
    sourceUrl: 'https://broker.example.com/listing/456',
    sourceBroker: 'Another Broker',
    scrapedAt: '2025-01-15T11:00:00Z'
  }
};

export const mockListingSold: ListingData = {
  price: 475000,
  status: 'Sold',
  propertyType: 'Townhouse',
  beds: 3,
  baths: 2.5,
  sqft: 1800,
  daysOnMarket: 8,
  pricePerSqft: 263.89,
  location: {
    address: '789 Elm Street',
    city: 'Troy',
    state: 'MI',
    zipCode: '48083',
    county: 'Oakland',
    coordinates: {
      latitude: 42.6064,
      longitude: -83.1498
    }
  },
  financial: {
    propertyTax: 6200,
    taxYear: 2024,
    hoaFee: 250,
    hoaFeeFrequency: 'monthly'
  },
  photos: [
    {
      url: 'https://cdn.example.com/sold1.jpg',
      order: 0,
      isMain: true
    }
  ],
  source: {
    sourceUrl: 'https://broker.example.com/listing/789',
    sourceBroker: 'Example Broker',
    scrapedAt: '2025-01-10T14:20:00Z',
    lastUpdated: '2025-01-14T09:15:00Z',
    mlsNumber: 'MLS-789456'
  }
};

export const mockListingArray: ListingData[] = [
  mockListingData,
  mockListingMinimal,
  mockListingSold
];

export const mockSearchResults: ListingSearchResult[] = [
  mockListingSearchResult,
  {
    listingId: 'listing-456',
    price: 299000,
    status: 'Pending',
    propertyType: 'Condo',
    beds: 2,
    baths: 2,
    address: '456 Oak Ave Unit 3B',
    city: 'Royal Oak',
    state: 'MI',
    zipCode: '48067',
    sourceUrl: 'https://broker.example.com/listing/456'
  }
];
