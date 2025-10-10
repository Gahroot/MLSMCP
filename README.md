# MLS Scraper MCP Server

Production-ready TypeScript 5.9+ MCP Server for scraping MLS-equivalent real estate data from local broker websites.

## Features

- **33 MCP Tools** for comprehensive property data access
- **Broker Pool Rotation** - Distributes load across 10-20 local brokers per market
- **Hash-Based + Fuzzy Deduplication** - Prevents duplicate listings across sources (85% similarity threshold)
- **Browser Pool** with Playwright + Stealth Mode for anti-detection
- **Multi-Tier Caching** - 15-30min for active listings, 24hr for comps, 7d for public records
- **GreatSchools & WalkScore Integration** with graceful fallbacks
- **Rate Limiting** - Per-domain windows with exponential backoff
- **Zero Tolerance Type Safety** - Strict TypeScript + Zod runtime validation

## Prerequisites

- Node.js 18+ (recommended: Node 20+)
- TypeScript 5.9+
- API Keys (optional but recommended):
  - [GreatSchools API](https://www.greatschools.org/api/) - For school ratings
  - [WalkScore API](https://www.walkscore.com/professional/api.php) - For walk/transit/bike scores

## Installation

```bash
# Install dependencies
npm install

# Install Playwright browsers
npx playwright install chromium

# Copy environment template
cp .env.example .env

# Edit .env and add your API keys (optional)
nano .env
```

## Configuration

### Environment Variables

Edit `.env` file:

```bash
# Required - Application
NODE_ENV=production
LOG_LEVEL=info

# Optional - API Keys (graceful degradation if not provided)
GREATSCHOOLS_API_KEY=your_key_here
WALKSCORE_API_KEY=your_key_here

# Cache Configuration
CACHE_ACTIVE_LISTINGS_TTL=30        # minutes (15-30)
CACHE_CHECK_PERIOD=120              # seconds

# Browser Pool
MAX_BROWSERS=5                       # concurrent browsers
BROWSER_RETIRE_AFTER_PAGES=100      # retire browser after N pages

# Rate Limiting
RATE_LIMIT_DELAY_MS=2000            # delay between requests per domain
MAX_RETRIES=3                        # max retries on failure

# Broker Pool
BROKERS_PER_QUERY=3                 # brokers to query simultaneously (2-3)
```

### Broker Sources

Edit `config/broker-sources.json` to configure brokers for your market:

```json
{
  "brokers": [
    {
      "id": "broker-name-market",
      "url": "https://broker-website.com",
      "market": "birmingham-mi",
      "idxPlatform": "idx-broker",
      "weight": 10,
      "status": "active"
    }
  ]
}
```

## Build

```bash
# Clean build
npm run build:clean

# Build only
npm run build

# Type check without emitting
npm run typecheck
```

## Usage

### Configure Brokers (Required)

Before using the server, configure brokers for your target markets. See `TESTING.md` for detailed setup instructions.

Quick example - create `config/broker-sources.json`:
```json
{
  "brokers": [
    {
      "id": "your-broker-market",
      "url": "https://broker-website.com",
      "market": "city-state",
      "idxPlatform": "idx-broker",
      "weight": 10,
      "lastUsed": 0,
      "failureCount": 0,
      "status": "active"
    }
  ]
}
```

### Start MCP Server

```bash
# Start server (stdio transport for Claude Desktop)
npm start

# Or with development mode
npm run dev
```

### Test Connection

```bash
# In another terminal, test the server
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | npm start
```

## Project Structure

```
src/
├── index.ts                      # MCP server entry point (stdio transport)
├── types/                        # TypeScript type definitions
│   ├── listing.ts                # Listing data types + Zod schemas
│   ├── scraper.ts                # Scraper infrastructure types
│   ├── saved-search.ts           # Saved search types
│   └── index.ts                  # Barrel exports
├── tools/                        # 33 MCP tool implementations
│   ├── search-listing/           # search_listings, get_listing_details
│   ├── market-analysis/          # Market stats, comps, trends
│   ├── property-details/         # Property features, taxes, schools, HOA
│   ├── agent-broker/             # Agent/broker search and details
│   ├── saved-searches/           # Saved search management
│   ├── map-location/             # Polygon/radius search, amenities, commute
│   ├── mortgage-financial/       # Mortgage calculator, affordability
│   └── export-reporting/         # Export listings, generate CMA reports
├── scrapers/                     # Scraping infrastructure
│   ├── browser-pool.ts           # Playwright browser pool manager
│   ├── idx-broker-parser.ts      # IDX Broker platform parser
│   ├── showcase-idx-parser.ts    # Showcase IDX parser
│   └── diverse-solutions-parser.ts # Diverse Solutions parser
├── cache/                        # Caching layer
│   └── cache-manager.ts          # Multi-tier cache with node-cache
├── integrations/                 # External API integrations
│   ├── greatschools.ts           # GreatSchools API client
│   └── walkscore.ts              # WalkScore API client
└── utils/                        # Utilities
    ├── logger.ts                 # File-based logger (no console.log)
    ├── rate-limiter.ts           # Per-domain rate limiting
    ├── deduplication.ts          # Hash-based + fuzzy deduplication
    ├── anti-bot.ts               # Anti-detection measures
    └── errors.ts                 # Custom error types
config/
├── config.ts                     # Zod-validated configuration
├── broker-sources.json           # Broker pool configuration
└── .env.example                  # Environment variable template
```

## Available MCP Tools

### Core Listing Tools (2)
- `search_listings` - Search properties with broker rotation
- `get_listing_details` - Get full listing details

### Market Analysis (5)
- `get_market_stats` - Market statistics for location
- `get_comparable_sales` - Find comparable sales
- `get_price_trends` - Price trends over time
- `get_inventory_levels` - Current inventory levels
- `get_days_on_market` - Average days on market

### Property Details (5)
- `get_property_features` - Detailed features and amenities
- `get_property_taxes` - Property tax information
- `get_school_info` - School ratings and districts
- `get_neighborhood_info` - Demographics and amenities
- `get_hoa_info` - HOA fees and rules

### Agent & Broker (5)
- `search_agents` - Search real estate agents
- `get_agent_details` - Agent profile and stats
- `get_agent_listings` - Agent's current listings
- `get_agent_sales_history` - Agent's transaction history
- `search_brokerages` - Search brokerages

### Saved Searches (4)
- `create_saved_search` - Save search criteria
- `list_saved_searches` - List all saved searches
- `delete_saved_search` - Delete saved search
- `get_new_listings` - Get new listings for saved search

### Map & Location (4)
- `search_by_polygon` - Search within custom boundary
- `search_by_radius` - Search within radius
- `get_nearby_amenities` - Find nearby amenities
- `get_commute_times` - Calculate commute times

### Mortgage & Financial (3)
- `calculate_mortgage` - Calculate mortgage payments
- `get_affordability` - Calculate home affordability
- `compare_financing` - Compare financing scenarios

### Export & Reporting (5)
- `export_listings` - Export to CSV/JSON/PDF
- `generate_cma_report` - Generate CMA report
- `get_listing_photos` - Get all listing photos
- `get_open_houses` - Get open house schedules
- `get_price_history` - Get price change history

## Architecture Highlights

### Automatic Broker Discovery 🆕 (Z.ai Powered)
The automatic discovery system is **fully implemented** and uses Z.ai's Web Search API for intelligent broker discovery.

**Features:**
- **Z.ai Web Search Integration**: LLM-optimized search results for broker discovery
- **Platform Detection**: Automatically identifies IDX platform (idx-broker, showcase-idx, diverse-solutions)
- **Quality Scoring**: Ranks brokers by confidence and domain authority
- **Persistent Caching**: Discovered brokers cached for 7 days in `data/discovered-brokers.json`
- **Success Tracking**: Monitors broker performance and adjusts rankings
- **Fallback Hierarchy**: Manual config → Cache → Z.ai Discovery

**Setup:**
1. Get Z.ai API key from https://z.ai/
2. Set environment variable: `ZAI_API_KEY=your_key`
3. System will automatically discover brokers for any US location

**How it works:**
1. User searches for "Birmingham, MI"
2. System checks `broker-sources.json` for manual brokers
3. If none found, searches "real estate agents Birmingham MI" via Z.ai
4. Visits top 20 broker sites and detects IDX platform
5. Scores brokers (platform confidence + domain quality)
6. Caches top 3 brokers for future queries
7. Tracks success/failure rates to improve rankings

**Graceful degradation:** Without Z.ai API key, system falls back to manual broker configuration (see `TESTING.md`)

### Broker Pool Rotation
- Weighted random selection from 10-20 brokers per market (manual config recommended)
- Automatic discovery infrastructure ready for API integration
- Load distribution prevents rate limiting
- Automatic failure tracking and broker retirement
- Configurable reuse threshold (default: 10 minutes)

### Deduplication Engine
- **Hash-based**: O(1) lookup by MLS number
- **Fuzzy matching**: Levenshtein distance for addresses (85% threshold)
- **Data merging**: Most recent data + fill missing fields from duplicates
- Tracks MLS numbers, URLs, and normalized addresses

### Multi-Tier Caching
- **Active listings**: 15-30 minutes (configurable)
- **Sold comps**: 24 hours
- **Public records**: 7 days
- **School data**: 24 hours
- **Walk scores**: 7 days (location-based scores are stable)

### Rate Limiting
- Per-domain request windows (20 req/min default)
- Minimum delay between requests (2s default)
- Exponential backoff with jitter (2^attempt * base)
- Automatic 429 detection and extended backoff

## Type Safety

- **Strict Mode Enabled**: All TypeScript strict flags active including `exactOptionalPropertyTypes`
- **Zero `any` Types**: Every value has explicit types
- **Runtime Validation**: Zod schemas for all external data
- **Immutable Config**: Frozen configuration object prevents mutations
- **No Warnings**: Zero tolerance for compiler warnings or linting issues

## Logs

Logs are written to `logs/mcp-server.log` with automatic rotation:
- **Max file size**: 10MB
- **Retained files**: 5 most recent
- **Structured JSON**: Each line is parseable JSON with timestamp, level, message, and metadata

```bash
tail -f logs/mcp-server.log
```

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:coverage
```

## Troubleshooting

### Browser issues
```bash
# Reinstall Playwright browsers
npx playwright install chromium --force
```

### Rate limiting
Increase delays in `.env`:
```bash
RATE_LIMIT_DELAY_MS=3000
MAX_RETRIES=5
```

### Cache issues
Delete cache and logs:
```bash
rm -rf logs/ cache-operations.log
```

## Production Considerations

1. **API Keys**: Set up GreatSchools and WalkScore API keys for full functionality
2. **Broker Sources**: Configure 10-20 local brokers for your target market
3. **Rate Limits**: Adjust per broker's robots.txt and terms of service
4. **Monitoring**: Tail logs to monitor scraping health
5. **Error Handling**: All tools have graceful fallbacks and detailed error messages

## License

MIT
