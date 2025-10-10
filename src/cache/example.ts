import { CacheManager } from './cache-manager';

// Initialize cache manager
const cacheManager = new CacheManager('./cache-operations.log');

// Example: Cache active listings
const listingKey = 'listing_123_main_st';
const listingData = {
  id: '123',
  address: '123 Main St',
  price: 500000,
  bedrooms: 3,
  bathrooms: 2,
  sqft: 2000,
};

cacheManager.set('activeListings', listingKey, listingData);

// Retrieve cached listing
const cached = cacheManager.get<typeof listingData>('activeListings', listingKey);
console.log('Cached listing:', cached);

// Example: Cache sold comps with pattern
const comps = [
  { price: 450000, soldDate: '2024-01-15', address: '100 Oak St' },
  { price: 475000, soldDate: '2024-02-01', address: '200 Oak St' },
  { price: 490000, soldDate: '2024-02-15', address: '300 Oak St' },
];

comps.forEach((comp, index) => {
  cacheManager.set('soldComps', `comp_area_west_${index}`, comp);
});

// Delete comps by pattern
const deletedCount = cacheManager.delPattern('soldComps', '^comp_area_west_');
console.log(`Deleted ${deletedCount} comps`);

// Example: Cache market stats with custom TTL
const marketKey = 'market_downtown_avg';
const marketData = { avgPrice: 525000, medianPrice: 500000, count: 150 };

// Override default 1-hour TTL with 30 minutes
cacheManager.set('marketStats', marketKey, marketData, 1800);

// Example: Check cache stats
const stats = cacheManager.getStats();
console.log('Cache statistics:', JSON.stringify(stats, null, 2));

// Example: Configure active listings TTL
cacheManager.setActiveListingsTTL(20); // Set to 20 minutes

// Example: Clear specific category
cacheManager.clear('marketStats');

// Example: Get TTL for key
const ttl = cacheManager.getTTL('activeListings', listingKey);
console.log(`TTL for ${listingKey}: ${ttl}ms`);
