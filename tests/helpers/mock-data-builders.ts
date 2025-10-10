/**
 * Test Helpers - Mock Data Builders
 */

import type { ListingData, PropertyStatus, PropertyType } from '../../src/types/listing';

/**
 * Fluent builder for creating mock listing data
 */
export class ListingDataBuilder {
  private data: Partial<ListingData> = {
    photos: [],
    source: {
      sourceUrl: 'https://broker.example.com/listing/test',
      sourceBroker: 'Test Broker',
      scrapedAt: new Date().toISOString()
    }
  };

  withPrice(price: number): this {
    this.data.price = price;
    return this;
  }

  withStatus(status: PropertyStatus): this {
    this.data.status = status;
    return this;
  }

  withPropertyType(type: PropertyType): this {
    this.data.propertyType = type;
    return this;
  }

  withBeds(beds: number): this {
    this.data.beds = beds;
    return this;
  }

  withBaths(baths: number): this {
    this.data.baths = baths;
    return this;
  }

  withSqft(sqft: number): this {
    this.data.sqft = sqft;
    if (this.data.price !== undefined) {
      this.data.pricePerSqft = this.data.price / sqft;
    }
    return this;
  }

  withLocation(city: string, state: string, zipCode: string): this {
    this.data.location = {
      address: '123 Test Street',
      city,
      state,
      zipCode,
      county: 'Test County'
    };
    return this;
  }

  withDaysOnMarket(days: number): this {
    this.data.daysOnMarket = days;
    return this;
  }

  withPhotos(count: number): this {
    this.data.photos = Array.from({ length: count }, (_, i) => ({
      url: `https://cdn.example.com/photo${i + 1}.jpg`,
      order: i,
      isMain: i === 0
    }));
    return this;
  }

  withTaxInfo(propertyTax: number, taxYear: number): this {
    this.data.financial = {
      ...this.data.financial,
      propertyTax,
      taxYear
    };
    return this;
  }

  withHOA(hoaFee: number, frequency: 'monthly' | 'quarterly' | 'annually'): this {
    this.data.financial = {
      ...this.data.financial,
      hoaFee,
      hoaFeeFrequency: frequency
    };
    return this;
  }

  withAgent(name: string, company: string): this {
    this.data.agent = {
      name,
      company
    };
    return this;
  }

  withSource(url: string, broker: string): this {
    this.data.source = {
      sourceUrl: url,
      sourceBroker: broker,
      scrapedAt: new Date().toISOString()
    };
    return this;
  }

  build(): ListingData {
    // Ensure required fields have defaults
    if (!this.data.price) this.data.price = 300000;
    if (!this.data.status) this.data.status = 'Active';
    if (!this.data.propertyType) this.data.propertyType = 'Single Family';
    if (!this.data.beds) this.data.beds = 3;
    if (!this.data.baths) this.data.baths = 2;
    if (!this.data.location) {
      this.data.location = {
        address: '123 Test Street',
        city: 'Test City',
        state: 'MI',
        zipCode: '48000',
        county: 'Test County'
      };
    }

    return this.data as ListingData;
  }
}

/**
 * Create a basic listing quickly
 */
export function createMockListing(overrides?: Partial<ListingData>): ListingData {
  const builder = new ListingDataBuilder();
  const base = builder.build();
  return { ...base, ...overrides };
}

/**
 * Create multiple listings
 */
export function createMockListings(count: number): ListingData[] {
  return Array.from({ length: count }, (_, i) => {
    return new ListingDataBuilder()
      .withPrice(300000 + i * 50000)
      .withBeds(2 + (i % 4))
      .withBaths(1 + (i % 3))
      .withLocation('Test City', 'MI', `4800${i}`)
      .withDaysOnMarket(i * 5)
      .withSource(
        `https://broker.example.com/listing/${i}`,
        'Test Broker'
      )
      .build();
  });
}

/**
 * Create listing with specific status
 */
export function createListingWithStatus(status: PropertyStatus): ListingData {
  return new ListingDataBuilder()
    .withStatus(status)
    .withDaysOnMarket(status === 'Sold' ? 30 : status === 'Pending' ? 45 : 10)
    .build();
}

/**
 * Create listing with full details
 */
export function createDetailedListing(): ListingData {
  return new ListingDataBuilder()
    .withPrice(525000)
    .withBeds(4)
    .withBaths(2.5)
    .withSqft(2400)
    .withLocation('Birmingham', 'MI', '48009')
    .withDaysOnMarket(15)
    .withPhotos(12)
    .withTaxInfo(8500, 2024)
    .withHOA(0, 'monthly')
    .withAgent('John Doe', 'Premier Realty')
    .build();
}
