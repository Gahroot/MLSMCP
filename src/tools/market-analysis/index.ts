/**
 * Market Analysis Tools - Barrel Export
 * Centralized exports for market statistics and analysis tools
 */

export {
  getMarketStats,
  type GetMarketStatsInput,
} from './get_market_stats.js';

export {
  getComparableSales,
  type GetComparableSalesInput,
} from './get_comparable_sales.js';

export {
  getPriceTrends,
  type GetPriceTrendsInput,
} from './get_price_trends.js';

export {
  getInventoryLevels,
  type GetInventoryLevelsInput,
} from './get_inventory_levels.js';

export {
  getDaysOnMarket,
  type GetDaysOnMarketInput,
} from './get_days_on_market.js';

export {
  GetMarketStatsInputSchema,
  GetComparableSalesInputSchema,
  GetPriceTrendsInputSchema,
  GetInventoryLevelsInputSchema,
  GetDaysOnMarketInputSchema,
  MarketStatsSchema,
  ComparableSaleSchema,
  PriceTrendsSchema,
  InventoryLevelsSchema,
  DaysOnMarketStatsSchema,
  isValidGetMarketStatsInput,
  isValidGetComparableSalesInput,
  isValidGetPriceTrendsInput,
  isValidGetInventoryLevelsInput,
  isValidGetDaysOnMarketInput,
} from './schemas.js';

export {
  type MarketStats,
  type ComparableSale,
  type PriceTrends,
  type PriceTrendPoint,
  type InventoryLevels,
  type DaysOnMarketStats,
  type TimeRange,
  type SimilarityCriteria,
} from './types.js';

export {
  median,
  average,
  percentile,
  countBy,
  groupBy,
  standardDeviation,
  coefficientOfVariation,
  percentageChange,
  determineTrend,
} from './statistics.js';
