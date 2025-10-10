# Testing the MLS Scraper

## Important Note About Automatic Discovery

The automatic broker discovery feature is **currently limited** due to search engine anti-bot protections:

- **DuckDuckGo HTML** blocks automated requests
- **Google Search** requires API keys with usage limits
- **Bing Search** has similar restrictions

### Current Status
The automatic discovery infrastructure is **fully implemented** and ready to use, but requires one of:
1. A search API key (Google Custom Search API, Bing Search API)
2. A proxy service for search scraping
3. Manual broker configuration (recommended for production)

## Testing with Manual Broker Configuration

The recommended approach is to manually configure brokers for your target markets. This provides better reliability and performance.

### Step 1: Create Broker Configuration

Create `config/broker-sources.json`:

```json
{
  "brokers": [
    {
      "id": "example-broker-birmingham-mi",
      "url": "https://example-realestate.com",
      "market": "birmingham-mi",
      "idxPlatform": "idx-broker",
      "weight": 10,
      "lastUsed": 0,
      "failureCount": 0,
      "status": "active"
    }
  ]
}
```

### Step 2: Find Local Brokers

To find brokers for your market:

1. **Google Search**: `"real estate" "Birmingham MI" "IDX"` or `"MLS search"`
2. **Look for small/local brokerages** (not Zillow, Realtor.com, Redfin)
3. **Check for property search pages** with listings

### Step 3: Identify IDX Platform

Visit the broker's property search page and check:

**IDX Broker** (most common):
- Look for `idx.js` or `idxwidgets.js` in page source
- URLs like `/idx-search` or `/idx/results`
- CSS classes with `IDX-` prefix

**Showcase IDX**:
- Look for `showcase-sdk.js` or `showcaseidx.com` references
- Classes like `showcase-listing` or `showcase-search`

**Diverse Solutions**:
- Look for `ds-idx.js` or `diversesolutions.com` references
- Classes like `ds-listings` or `ds-search`

### Step 4: Test the Configuration

```bash
# Build the project
npm run build

# Test with search_listings tool
# (You'll need to integrate with Claude Desktop or use MCP test client)
```

## Example Broker Sources

Here are some example patterns for different markets:

### Birmingham, MI
```json
{
  "id": "hall-hunter-birmingham-mi",
  "url": "https://hallhunter.com",
  "market": "birmingham-mi",
  "idxPlatform": "idx-broker",
  "weight": 10,
  "status": "active"
}
```

### Austin, TX
```json
{
  "id": "realty-austin-tx",
  "url": "https://example-austin-realty.com",
  "market": "austin-tx",
  "idxPlatform": "showcase-idx",
  "weight": 10,
  "status": "active"
}
```

## Future: Enabling Automatic Discovery

To enable automatic discovery in the future, you would need to:

### Option 1: Google Custom Search API
```bash
# Get API key from https://developers.google.com/custom-search
export GOOGLE_SEARCH_API_KEY="your-key"
export GOOGLE_SEARCH_CX="your-search-engine-id"
```

Then update `src/services/broker-discovery.ts` to use Google API instead of DuckDuckGo HTML.

### Option 2: Proxy Service
Use a proxy rotation service like:
- ScraperAPI
- Bright Data
- Oxylabs

### Option 3: Manual Headless Browser with Rotation
Implement user agent rotation, proxy rotation, and realistic delays to avoid detection.

## Testing Individual Components

### Test Cache System
```bash
node -e "
import { cacheBrokers, getCachedBrokers } from './dist/src/services/broker-cache.js';

const testBrokers = [{
  url: 'https://example.com',
  name: 'Test Broker',
  domain: 'example.com',
  platform: 'idx-broker',
  confidence: 0.9,
  score: 85
}];

await cacheBrokers('test-market', testBrokers);
const cached = await getCachedBrokers('test-market');
console.log('Cached:', cached);
"
```

### Test Deduplication
```bash
npm test tests/utils/deduplication.test.ts
```

### Test Platform Detection
The platform detection logic in `src/services/broker-discovery.ts` is ready to use once you have access to broker websites.

## Architecture Summary

The automatic discovery system has these components ready:

✅ **Broker Discovery Service** (`src/services/broker-discovery.ts`)
- Search engine integration (needs API key or proxy)
- Platform detection with confidence scoring
- Quality ranking algorithm

✅ **Persistent Cache** (`src/services/broker-cache.ts`)
- 7-day TTL for discovered brokers
- Success/failure tracking
- Automatic cleanup

✅ **Integration** (`src/tools/search-listing/search-listings.ts`)
- Fallback hierarchy: Manual → Cache → Discovery
- Automatic stats tracking
- Seamless switching between modes

🚧 **Search Engine Access** (blocked)
- Needs API key or proxy service
- Alternative: manual configuration works perfectly

## Recommended Production Setup

For production use:

1. **Manually configure 3-5 brokers per market** you serve
2. **Monitor broker performance** via logs
3. **Add/remove brokers** based on success rates
4. **Keep automatic discovery disabled** until search API available

This approach gives you:
- ✅ Reliable, predictable scraping
- ✅ Better performance (no discovery overhead)
- ✅ Full control over broker quality
- ✅ Compliance with broker ToS
