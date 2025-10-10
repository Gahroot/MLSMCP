import { describe, it, expect } from 'vitest';
import { exportListings, type Listing } from '../src/tools/export-reporting/export_listings.js';
import { generateCMAReport } from '../src/tools/export-reporting/generate_cma_report.js';

const sampleListings: Listing[] = [
  {
    address: '123 Main St',
    price: 500000,
    bedrooms: 3,
    bathrooms: 2,
    sqft: 2000,
    yearBuilt: 2010,
    propertyType: 'Single Family',
    status: 'Active',
    daysOnMarket: 15
  },
  {
    address: '456 Oak Ave',
    price: 450000,
    bedrooms: 3,
    bathrooms: 2.5,
    sqft: 1800,
    yearBuilt: 2015,
    propertyType: 'Single Family',
    status: 'Active',
    daysOnMarket: 20
  },
  {
    address: '789 Pine Dr',
    price: 550000,
    bedrooms: 4,
    bathrooms: 3,
    sqft: 2200,
    yearBuilt: 2018,
    propertyType: 'Single Family',
    status: 'Pending',
    daysOnMarket: 10
  }
];

describe('Export Listings', () => {
  it('exports listings to CSV format', async () => {
    const result = await exportListings({
      listings: sampleListings,
      format: 'csv'
    });

    expect(result.format).toBe('csv');
    expect(result.recordCount).toBe(3);
    expect(result.data).toBeDefined();
    expect(result.data).toContain('address');
    expect(result.data).toContain('123 Main St');
    expect(result.data).toContain('456 Oak Ave');
  });

  it('exports listings to JSON format', async () => {
    const result = await exportListings({
      listings: sampleListings,
      format: 'json'
    });

    expect(result.format).toBe('json');
    expect(result.recordCount).toBe(3);
    expect(result.data).toBeDefined();

    const parsed = JSON.parse(result.data ?? '[]');
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toHaveProperty('address');
    expect(parsed[0]?.address).toBe('123 Main St');
  });

  it('exports only selected fields', async () => {
    const result = await exportListings({
      listings: sampleListings,
      format: 'json',
      fields: ['address', 'price', 'bedrooms']
    });

    const parsed = JSON.parse(result.data ?? '[]');
    expect(parsed[0]).toHaveProperty('address');
    expect(parsed[0]).toHaveProperty('price');
    expect(parsed[0]).toHaveProperty('bedrooms');
    expect(parsed[0]).not.toHaveProperty('bathrooms');
    expect(parsed[0]).not.toHaveProperty('sqft');
  });

  it('handles CSV field escaping correctly', async () => {
    const listingsWithSpecialChars: Listing[] = [
      {
        address: '123 "Quoted" St, City',
        price: 500000,
        bedrooms: 3,
        bathrooms: 2,
        description: 'Beautiful home with\nnewlines and, commas'
      }
    ];

    const result = await exportListings({
      listings: listingsWithSpecialChars,
      format: 'csv'
    });

    expect(result.data).toContain('"123 ""Quoted"" St, City"');
    expect(result.data).toContain('"Beautiful home with\nnewlines and, commas"');
  });

  it('validates input', async () => {
    await expect(exportListings({
      listings: [],
      format: 'csv'
    })).rejects.toThrow('No listings to export');

    await expect(exportListings({
      listings: sampleListings,
      format: 'csv',
      fields: ['nonexistent']
    })).rejects.toThrow("Field 'nonexistent' not found");
  });

  it('includes all fields when none specified', async () => {
    const result = await exportListings({
      listings: sampleListings,
      format: 'json'
    });

    expect(result.fields).toContain('address');
    expect(result.fields).toContain('price');
    expect(result.fields).toContain('bedrooms');
    expect(result.fields).toContain('bathrooms');
    expect(result.fields.length).toBeGreaterThan(5);
  });
});

describe('CMA Report Generator', () => {
  const subjectProperty: Listing = {
    address: '100 Test St',
    price: 0, // Subject property price to be estimated
    bedrooms: 3,
    bathrooms: 2.5,
    sqft: 2000,
    yearBuilt: 2012,
    propertyType: 'Single Family'
  };

  it('generates CMA report with estimated value', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    expect(result.report.estimatedValue.recommended).toBeGreaterThan(0);
    expect(result.report.estimatedValue.low).toBeLessThan(result.report.estimatedValue.mid);
    expect(result.report.estimatedValue.mid).toBe(result.report.estimatedValue.recommended);
    expect(result.report.estimatedValue.high).toBeGreaterThan(result.report.estimatedValue.mid);
  });

  it('calculates similarity scores for comparables', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    expect(result.report.comparables).toHaveLength(3);
    for (const comp of result.report.comparables) {
      expect(comp.similarityScore).toBeGreaterThanOrEqual(0);
      expect(comp.similarityScore).toBeLessThanOrEqual(100);
    }

    // Should be sorted by similarity (highest first)
    expect(result.report.comparables[0]?.similarityScore).toBeGreaterThanOrEqual(
      result.report.comparables[1]?.similarityScore ?? 0
    );
  });

  it('calculates price adjustments correctly', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    const comp = result.report.comparables[0];
    expect(comp).toBeDefined();
    expect(comp?.adjustments).toBeDefined();
    expect(comp?.adjustments.adjustedPrice).toBeGreaterThan(0);
  });

  it('determines market condition', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    expect(['hot', 'balanced', 'slow']).toContain(result.report.marketStats.marketCondition);
  });

  it('calculates price trends', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    const trends = result.report.priceTrends;
    expect(trends.averagePrice).toBe(500000);
    expect(trends.medianPrice).toBe(500000);
    expect(trends.pricePerSqft).toBeGreaterThan(0);
    expect(trends.priceRange.min).toBe(450000);
    expect(trends.priceRange.max).toBe(550000);
  });

  it('generates HTML report format', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'html'
    });

    expect(result.format).toBe('html');
    expect(result.data).toContain('<!DOCTYPE html>');
    expect(result.data).toContain('Comparative Market Analysis');
    expect(result.data).toContain(subjectProperty.address);
    expect(result.data).toContain('Estimated Value');
  });

  it('includes market stats in report', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    expect(result.report.marketStats.totalComps).toBe(3);
    expect(result.report.marketStats.averageDaysOnMarket).toBeCloseTo(15, 0);
  });

  it('validates input', async () => {
    await expect(generateCMAReport({
      subjectProperty,
      comparables: [],
      format: 'json'
    })).rejects.toThrow('At least one comparable property is required');
  });

  it('returns report object in result', async () => {
    const result = await generateCMAReport({
      subjectProperty,
      comparables: sampleListings,
      format: 'json'
    });

    expect(result.report).toBeDefined();
    expect(result.report.subjectProperty).toBe(subjectProperty);
    expect(result.report.generatedAt).toBeDefined();
  });
});
