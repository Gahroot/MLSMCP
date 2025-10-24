import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { promises as fs } from 'fs';
import { join } from 'path';
import { config } from '../config/config.js';
import { logger } from './utils/logger.js';
import { BrowserPool } from './scrapers/browser-pool.js';
import { CacheManager } from './cache/cache-manager.js';
import { searchListings, SearchListingsInputSchema } from './tools/search-listing/search-listings.js';
import { getListingDetails, GetListingDetailsInputSchema } from './tools/search-listing/get-listing-details.js';
import { getListingPhotos, GetListingPhotosInputSchema } from './tools/search-listing/get-listing-photos.js';
import { getOpenHouses, GetOpenHousesInputSchema } from './tools/search-listing/get-open-houses.js';
import { getPriceHistory, GetPriceHistoryInputSchema } from './tools/search-listing/get-price-history.js';
import {
  getMarketStats,
  GetMarketStatsInputSchema,
  getComparableSales,
  GetComparableSalesInputSchema,
  getPriceTrends,
  GetPriceTrendsInputSchema,
  getInventoryLevels,
  GetInventoryLevelsInputSchema,
  getDaysOnMarket,
  GetDaysOnMarketInputSchema
} from './tools/market-analysis/index.js';
import { searchAgents } from './tools/agent-broker/search_agents.js';
import { getAgentDetails } from './tools/agent-broker/get_agent_details.js';
import { getAgentListings } from './tools/agent-broker/get_agent_listings.js';
import { getAgentSalesHistory } from './tools/agent-broker/get_agent_sales_history.js';
import { searchBrokerages } from './tools/agent-broker/search_brokerages.js';
import {
  createSavedSearch,
  CreateSavedSearchInputSchema,
  listSavedSearches,
  ListSavedSearchesInputSchema,
  deleteSavedSearch,
  DeleteSavedSearchInputSchema,
  getNewListings,
  GetNewListingsInputSchema
} from './tools/saved-searches/index.js';
import { searchByPolygon, SearchByPolygonInputSchema } from './tools/map-location/search_by_polygon.js';
import { searchByRadius, SearchByRadiusInputSchema } from './tools/map-location/search_by_radius.js';
import { getNearbyAmenities, GetNearbyAmenitiesInputSchema } from './tools/map-location/get_nearby_amenities.js';
import { getCommuteTimes, GetCommuteTimesInputSchema } from './tools/map-location/get_commute_times.js';
import { calculateMortgageHandler } from './tools/mortgage-financial/calculate_mortgage.js';
import { getAffordabilityHandler } from './tools/mortgage-financial/get_affordability.js';
import { compareFinancingHandler } from './tools/mortgage-financial/compare_financing.js';
import { exportListingsHandler } from './tools/export-reporting/export_listings.js';
import { generateCMAReportHandler } from './tools/export-reporting/generate_cma_report.js';
import { getPropertyFeatures, PropertyFeaturesInputSchema } from './tools/property-details/get_property_features.js';
import { getPropertyTaxes, PropertyTaxesInputSchema } from './tools/property-details/get_property_taxes.js';
import { getSchoolInfo, SchoolInfoInputSchema } from './tools/property-details/get_school_info.js';
import { getNeighborhoodInfo, NeighborhoodInfoInputSchema } from './tools/property-details/get_neighborhood_info.js';
import { getHoaInfo, HoaInfoInputSchema } from './tools/property-details/get_hoa_info.js';
import { GreatSchoolsClient } from './integrations/greatschools.js';
import { WalkScoreClient } from './integrations/walkscore.js';

// Initialize core services
const cache = new CacheManager();
const browserPool = new BrowserPool();
const greatSchoolsClient = new GreatSchoolsClient(cache);
const walkScoreClient = new WalkScoreClient(cache);

// Error handling wrapper
function wrapToolHandler<T extends z.ZodTypeAny>(
  handler: (params: z.infer<T>) => Promise<unknown>
) {
  return async (params: z.infer<T>) => {
    try {
      const result = await handler(params);
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(result, null, 2)
          }
        ]
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error('Tool execution failed', { error: errorMessage, params });

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              error: true,
              message: errorMessage,
              params
            }, null, 2)
          }
        ],
        isError: true
      };
    }
  };
}

// Create MCP server
const server = new Server(
  {
    name: 'mls-scraper',
    version: '1.0.0'
  },
  {
    capabilities: {
      tools: {}
    }
  }
);

logger.info('MLS Scraper MCP Server initializing');

// ===== SEARCH & LISTING TOOLS =====

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'search_listings',
      description: 'Search for real estate listings by location, price, beds/baths',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          minPrice: { type: 'number', description: 'Minimum price' },
          maxPrice: { type: 'number', description: 'Maximum price' },
          beds: { type: 'number', description: 'Number of bedrooms' },
          baths: { type: 'number', description: 'Number of bathrooms' },
          propertyType: { type: 'string', description: 'Property type (house, condo, land, etc.)' },
          status: { type: 'string', description: 'Listing status (active, pending, sold)' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_listing_details',
      description: 'Get detailed information about a specific listing',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_listing_photos',
      description: 'Get all photos for a listing',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' },
          maxPhotos: { type: 'number', description: 'Maximum number of photos to return' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_open_houses',
      description: 'Get open house schedule for listings',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          startDate: { type: 'string', description: 'Start date (ISO format)' },
          endDate: { type: 'string', description: 'End date (ISO format)' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_price_history',
      description: 'Get price history for a listing',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' }
        },
        required: ['listingId']
      }
    },

    // ===== MARKET ANALYSIS TOOLS =====

    {
      name: 'get_market_stats',
      description: 'Get market statistics for a location',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          propertyType: { type: 'string', description: 'Property type to analyze' },
          timeRange: { type: 'string', description: 'Time range (30days, 90days, 1year)' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_comparable_sales',
      description: 'Get comparable sales (comps) for a property',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' },
          radius: { type: 'number', description: 'Search radius in miles' },
          maxComps: { type: 'number', description: 'Maximum number of comps to return' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_price_trends',
      description: 'Get price trends for a location over time',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          propertyType: { type: 'string', description: 'Property type' },
          months: { type: 'number', description: 'Number of months to analyze' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_inventory_levels',
      description: 'Get current inventory levels for a market',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          propertyType: { type: 'string', description: 'Property type' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_days_on_market',
      description: 'Get average days on market statistics',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          propertyType: { type: 'string', description: 'Property type' }
        },
        required: ['location']
      }
    },

    // ===== AGENT & BROKER TOOLS =====

    {
      name: 'search_agents',
      description: 'Search for real estate agents',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          specialization: { type: 'string', description: 'Agent specialization' },
          minRating: { type: 'number', description: 'Minimum rating (1-5)' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_agent_details',
      description: 'Get detailed information about an agent',
      inputSchema: {
        type: 'object' as const,
        properties: {
          agentId: { type: 'string', description: 'Agent ID' }
        },
        required: ['agentId']
      }
    },
    {
      name: 'get_agent_listings',
      description: 'Get all listings for a specific agent',
      inputSchema: {
        type: 'object' as const,
        properties: {
          agentId: { type: 'string', description: 'Agent ID' },
          status: { type: 'string', description: 'Listing status filter' }
        },
        required: ['agentId']
      }
    },
    {
      name: 'get_agent_sales_history',
      description: 'Get sales history for an agent',
      inputSchema: {
        type: 'object' as const,
        properties: {
          agentId: { type: 'string', description: 'Agent ID' },
          months: { type: 'number', description: 'Number of months to retrieve' }
        },
        required: ['agentId']
      }
    },
    {
      name: 'search_brokerages',
      description: 'Search for real estate brokerages',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' },
          minAgents: { type: 'number', description: 'Minimum number of agents' }
        },
        required: ['location']
      }
    },

    // ===== PROPERTY DETAILS TOOLS =====

    {
      name: 'get_property_features',
      description: 'Get detailed property features and amenities',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_property_taxes',
      description: 'Get property tax information',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_school_info',
      description: 'Get school information for a property',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_neighborhood_info',
      description: 'Get neighborhood demographics and amenities',
      inputSchema: {
        type: 'object' as const,
        properties: {
          location: { type: 'string', description: 'City, state or zip code' }
        },
        required: ['location']
      }
    },
    {
      name: 'get_hoa_info',
      description: 'Get HOA information for a property',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' }
        },
        required: ['listingId']
      }
    },

    // ===== SAVED SEARCHES & ALERTS =====

    {
      name: 'create_saved_search',
      description: 'Create a saved search with criteria',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: { type: 'string', description: 'Search name' },
          criteria: { type: 'object', description: 'Search criteria object' }
        },
        required: ['name', 'criteria']
      }
    },
    {
      name: 'list_saved_searches',
      description: 'List all saved searches',
      inputSchema: {
        type: 'object' as const,
        properties: {
          userId: { type: 'string', description: 'User ID' }
        },
        required: ['userId']
      }
    },
    {
      name: 'delete_saved_search',
      description: 'Delete a saved search',
      inputSchema: {
        type: 'object' as const,
        properties: {
          searchId: { type: 'string', description: 'Saved search ID' }
        },
        required: ['searchId']
      }
    },
    {
      name: 'get_new_listings',
      description: 'Get new listings matching saved search criteria',
      inputSchema: {
        type: 'object' as const,
        properties: {
          searchId: { type: 'string', description: 'Saved search ID' },
          since: { type: 'string', description: 'Get listings since this date (ISO format)' }
        },
        required: ['searchId']
      }
    },

    // ===== MAP & LOCATION TOOLS =====

    {
      name: 'search_by_polygon',
      description: 'Search listings within a custom polygon boundary',
      inputSchema: {
        type: 'object' as const,
        properties: {
          polygon: { type: 'array', description: 'Array of [lat, lng] coordinates' },
          filters: { type: 'object', description: 'Additional search filters' }
        },
        required: ['polygon']
      }
    },
    {
      name: 'search_by_radius',
      description: 'Search listings within radius of a point',
      inputSchema: {
        type: 'object' as const,
        properties: {
          latitude: { type: 'number', description: 'Center latitude' },
          longitude: { type: 'number', description: 'Center longitude' },
          radius: { type: 'number', description: 'Radius in miles' },
          filters: { type: 'object', description: 'Additional search filters' }
        },
        required: ['latitude', 'longitude', 'radius']
      }
    },
    {
      name: 'get_nearby_amenities',
      description: 'Get nearby amenities for a property',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' },
          types: { type: 'array', description: 'Amenity types to search (school, grocery, park, etc.)' }
        },
        required: ['listingId']
      }
    },
    {
      name: 'get_commute_times',
      description: 'Get commute times from property to locations',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' },
          destinations: { type: 'array', description: 'Array of destination addresses' },
          mode: { type: 'string', description: 'Transportation mode (driving, transit, walking)' }
        },
        required: ['listingId', 'destinations']
      }
    },

    // ===== MORTGAGE & FINANCIAL TOOLS =====

    {
      name: 'calculate_mortgage',
      description: 'Calculate mortgage payment estimates',
      inputSchema: {
        type: 'object' as const,
        properties: {
          price: { type: 'number', description: 'Property price' },
          downPayment: { type: 'number', description: 'Down payment amount' },
          interestRate: { type: 'number', description: 'Annual interest rate (percentage)' },
          termYears: { type: 'number', description: 'Loan term in years' },
          propertyTax: { type: 'number', description: 'Annual property tax' },
          insurance: { type: 'number', description: 'Annual home insurance' },
          hoaFees: { type: 'number', description: 'Monthly HOA fees' }
        },
        required: ['price', 'downPayment', 'interestRate', 'termYears']
      }
    },
    {
      name: 'get_affordability',
      description: 'Calculate home affordability based on income',
      inputSchema: {
        type: 'object' as const,
        properties: {
          annualIncome: { type: 'number', description: 'Annual income' },
          monthlyDebts: { type: 'number', description: 'Monthly debt payments' },
          downPayment: { type: 'number', description: 'Available down payment' },
          interestRate: { type: 'number', description: 'Expected interest rate' }
        },
        required: ['annualIncome', 'downPayment']
      }
    },
    {
      name: 'compare_financing',
      description: 'Compare different financing options',
      inputSchema: {
        type: 'object' as const,
        properties: {
          price: { type: 'number', description: 'Property price' },
          scenarios: { type: 'array', description: 'Array of financing scenarios to compare' }
        },
        required: ['price', 'scenarios']
      }
    },

    // ===== EXPORT & REPORTING TOOLS =====

    {
      name: 'export_listings',
      description: 'Export search results to various formats',
      inputSchema: {
        type: 'object' as const,
        properties: {
          searchId: { type: 'string', description: 'Search ID or criteria' },
          format: { type: 'string', description: 'Export format (csv, json, pdf)' },
          fields: { type: 'array', description: 'Fields to include in export' }
        },
        required: ['searchId', 'format']
      }
    },
    {
      name: 'generate_cma_report',
      description: 'Generate Comparative Market Analysis report',
      inputSchema: {
        type: 'object' as const,
        properties: {
          listingId: { type: 'string', description: 'MLS listing ID' },
          format: { type: 'string', description: 'Report format (pdf, html)' }
        },
        required: ['listingId']
      }
    }
  ]
}));

// Tool call handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  logger.info(`Tool called: ${name}`, args);

  // Tool handlers with production implementations
  const handlers: Record<string, (params: unknown) => Promise<unknown>> = {
    search_listings: async (params) => {
      const validated = SearchListingsInputSchema.parse(params);
      return await searchListings(validated, browserPool, cache);
    },
    get_listing_details: async (params) => {
      const validated = GetListingDetailsInputSchema.parse(params);
      return await getListingDetails(validated, browserPool, cache);
    },
    get_listing_photos: async (params) => {
      const validated = GetListingPhotosInputSchema.parse(params);
      return await getListingPhotos(validated, browserPool, cache);
    },
    get_open_houses: async (params) => {
      const validated = GetOpenHousesInputSchema.parse(params);
      return await getOpenHouses(validated, browserPool, cache);
    },
    get_price_history: async (params) => {
      const validated = GetPriceHistoryInputSchema.parse(params);
      return await getPriceHistory(validated, browserPool, cache);
    },
    get_market_stats: async (params) => {
      const validated = GetMarketStatsInputSchema.parse(params);
      const searchResults = await searchListings({ location: validated.location }, browserPool, cache);
      return getMarketStats(searchResults.results as unknown as readonly import('./types/listing.js').ListingData[], {
        location: validated.location,
        timeRange: validated.timeRange,
        ...(validated.propertyType !== undefined && { propertyType: validated.propertyType })
      });
    },
    get_comparable_sales: async (params) => {
      const validated = GetComparableSalesInputSchema.parse(params);
      const searchResults = await searchListings({ location: '' }, browserPool, cache);
      return getComparableSales(searchResults.results as unknown as readonly import('./types/listing.js').ListingData[], {
        subjectProperty: {
          beds: validated.subjectProperty.beds,
          baths: validated.subjectProperty.baths,
          propertyType: validated.subjectProperty.propertyType,
          ...(validated.subjectProperty.sqft !== undefined && { sqft: validated.subjectProperty.sqft }),
          ...(validated.subjectProperty.yearBuilt !== undefined && { yearBuilt: validated.subjectProperty.yearBuilt })
        },
        subjectLatitude: validated.subjectLatitude,
        subjectLongitude: validated.subjectLongitude,
        ...(validated.maxDistanceMiles !== undefined && { maxDistanceMiles: validated.maxDistanceMiles }),
        ...(validated.maxResults !== undefined && { maxResults: validated.maxResults })
      }, cache);
    },
    get_price_trends: async (params) => {
      const validated = GetPriceTrendsInputSchema.parse(params);
      const searchResults = await searchListings({ location: validated.location }, browserPool, cache);
      return getPriceTrends(searchResults.results as unknown as readonly import('./types/listing.js').ListingData[], {
        location: validated.location,
        ...(validated.propertyType !== undefined && { propertyType: validated.propertyType }),
        ...(validated.monthsBack !== undefined && { monthsBack: validated.monthsBack })
      }, cache);
    },
    get_inventory_levels: async (params) => {
      const validated = GetInventoryLevelsInputSchema.parse(params);
      const searchResults = await searchListings({ location: validated.location }, browserPool, cache);
      return getInventoryLevels(searchResults.results as unknown as readonly import('./types/listing.js').ListingData[], {
        location: validated.location,
        ...(validated.propertyType !== undefined && { propertyType: validated.propertyType })
      }, cache);
    },
    get_days_on_market: async (params) => {
      const validated = GetDaysOnMarketInputSchema.parse(params);
      const searchResults = await searchListings({ location: validated.location }, browserPool, cache);
      return getDaysOnMarket(searchResults.results as unknown as readonly import('./types/listing.js').ListingData[], {
        location: validated.location,
        ...(validated.propertyType !== undefined && { propertyType: validated.propertyType })
      }, cache);
    },
    search_agents: async (params) => {
      return await searchAgents(params as import('./tools/agent-broker/types.js').SearchAgentsParams);
    },
    get_agent_details: async (params) => {
      return await getAgentDetails(params as import('./tools/agent-broker/types.js').GetAgentDetailsParams);
    },
    get_agent_listings: async (params) => {
      return await getAgentListings(params as import('./tools/agent-broker/types.js').GetAgentListingsParams);
    },
    get_agent_sales_history: async (params) => {
      return await getAgentSalesHistory(params as import('./tools/agent-broker/types.js').GetAgentSalesHistoryParams);
    },
    search_brokerages: async (params) => {
      return await searchBrokerages(params as import('./tools/agent-broker/types.js').SearchBrokeragesParams);
    },
    get_property_features: async (params) => {
      const validated = PropertyFeaturesInputSchema.parse(params);
      return await getPropertyFeatures(validated);
    },
    get_property_taxes: async (params) => {
      const validated = PropertyTaxesInputSchema.parse(params);
      return await getPropertyTaxes(validated);
    },
    get_school_info: async (params) => {
      const validated = SchoolInfoInputSchema.parse(params);
      return await getSchoolInfo(validated);
    },
    get_neighborhood_info: async (params) => {
      const validated = NeighborhoodInfoInputSchema.parse(params);
      return await getNeighborhoodInfo(validated);
    },
    get_hoa_info: async (params) => {
      const validated = HoaInfoInputSchema.parse(params);
      return await getHoaInfo(validated);
    },
    create_saved_search: async (params) => {
      const validated = CreateSavedSearchInputSchema.parse(params);
      return await createSavedSearch(validated);
    },
    list_saved_searches: async (params) => {
      const validated = ListSavedSearchesInputSchema.parse(params);
      return await listSavedSearches(validated);
    },
    delete_saved_search: async (params) => {
      const validated = DeleteSavedSearchInputSchema.parse(params);
      return await deleteSavedSearch(validated);
    },
    get_new_listings: async (params) => {
      const validated = GetNewListingsInputSchema.parse(params);
      return await getNewListings(validated);
    },
    search_by_polygon: async (params) => {
      const validated = SearchByPolygonInputSchema.parse(params);
      return await searchByPolygon(validated, browserPool, cache);
    },
    search_by_radius: async (params) => {
      const validated = SearchByRadiusInputSchema.parse(params);
      return await searchByRadius(validated, browserPool, cache);
    },
    get_nearby_amenities: async (params) => {
      const validated = GetNearbyAmenitiesInputSchema.parse(params);
      return await getNearbyAmenities(validated, cache, greatSchoolsClient, walkScoreClient);
    },
    get_commute_times: async (params) => {
      const validated = GetCommuteTimesInputSchema.parse(params);
      return await getCommuteTimes(validated, cache);
    },
    calculate_mortgage: async (params) => calculateMortgageHandler(params as any),
    get_affordability: async (params) => getAffordabilityHandler(params as any),
    compare_financing: async (params) => compareFinancingHandler(params as any),
    export_listings: async (params) => exportListingsHandler(params as any),
    generate_cma_report: async (params) => generateCMAReportHandler(params as any)
  };

  const handler = handlers[name];

  if (!handler) {
    logger.error(`Unknown tool: ${name}`);
    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({ error: true, message: `Unknown tool: ${name}` })
        }
      ],
      isError: true
    };
  }

  try {
    const result = await handler(args);
    logger.info(`Tool completed: ${name}`, { result });

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Tool failed: ${name}`, { error: errorMessage, args });

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({
            error: true,
            message: errorMessage,
            tool: name,
            params: args
          }, null, 2)
        }
      ],
      isError: true
    };
  }
});

// Start server
async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info('MLS Scraper MCP Server started successfully');
}

main().catch((error) => {
  logger.error('Server failed to start', { error: error instanceof Error ? error.message : error });
  process.exit(1);
});
