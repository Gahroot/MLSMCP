/**
 * Get historical sales data for a specific real estate agent
 * Includes transaction history and calculated statistics
 */

import { z } from 'zod';
import type { BrokerSource } from '../../types/scraper.js';
import type {
  GetAgentSalesHistoryParams,
  GetAgentSalesHistoryResponse,
  SalesTransaction,
  SalesStatistics
} from './types.js';

/**
 * Zod schema for input validation
 */
const GetAgentSalesHistoryParamsSchema = z.object({
  agentId: z.string().min(1, 'Agent ID is required'),
  months: z.number().int().positive('Months parameter must be a positive number').optional()
});

/**
 * Parse sales transaction from scraped data
 */
function parseTransaction(transactionData: {
  id: string;
  address: string;
  price: string;
  date: string;
  propertyType: string;
  daysOnMarket: string;
}): SalesTransaction | null {
  try {
    // Validate required fields
    if (
      !transactionData.id ||
      !transactionData.address ||
      !transactionData.date
    ) {
      return null;
    }

    // Parse numeric fields
    const salePrice = Number.parseFloat(
      transactionData.price.replace(/[^0-9.]/g, '')
    );
    const daysOnMarket = Number.parseInt(transactionData.daysOnMarket, 10);

    // Validate numeric values
    if (Number.isNaN(salePrice) || Number.isNaN(daysOnMarket)) {
      return null;
    }

    if (salePrice < 0 || daysOnMarket < 0) {
      return null;
    }

    return {
      transactionId: transactionData.id,
      address: transactionData.address,
      salePrice,
      saleDate: transactionData.date,
      propertyType: transactionData.propertyType || 'Unknown',
      daysOnMarket
    };
  } catch {
    return null;
  }
}

/**
 * Calculate statistics from transaction array
 */
function calculateStatistics(
  transactions: readonly SalesTransaction[]
): SalesStatistics | null {
  if (transactions.length === 0) {
    return null;
  }

  // Calculate totals
  const totalSales = transactions.length;
  const totalVolume = transactions.reduce(
    (sum, t) => sum + t.salePrice,
    0
  );

  // Calculate averages
  const averageSalePrice = totalVolume / totalSales;
  const averageDaysOnMarket =
    transactions.reduce((sum, t) => sum + t.daysOnMarket, 0) / totalSales;

  // Find most recent transaction
  const sortedByDate = [...transactions].sort((a, b) => {
    const dateA = new Date(a.saleDate).getTime();
    const dateB = new Date(b.saleDate).getTime();
    return dateB - dateA;
  });

  const lastTransactionDate = sortedByDate[0]?.saleDate ?? '';

  return {
    totalSales,
    totalVolume,
    averageSalePrice,
    averageDaysOnMarket,
    lastTransactionDate
  };
}

/**
 * Filter transactions by date range (last N months)
 */
function filterTransactionsByMonths(
  transactions: readonly SalesTransaction[],
  months?: number
): readonly SalesTransaction[] {
  if (!months || months <= 0) {
    return transactions;
  }

  const cutoffDate = new Date();
  cutoffDate.setMonth(cutoffDate.getMonth() - months);
  const cutoffTime = cutoffDate.getTime();

  return transactions.filter(transaction => {
    const transactionTime = new Date(transaction.saleDate).getTime();
    return transactionTime >= cutoffTime;
  });
}

/**
 * Get sales history for a specific agent
 *
 * @param params - Agent ID and optional month range
 * @returns Promise with transaction history and statistics
 */
export async function getAgentSalesHistory(
  params: GetAgentSalesHistoryParams
): Promise<GetAgentSalesHistoryResponse> {
  const { BrowserPool } = await import('../../scrapers/browser-pool.js');
  const { AgentParser } = await import('../../scrapers/agent-parser.js');
  const { CacheManager } = await import('../../cache/cache-manager.js');
  const { logger } = await import('../../utils/logger.js');

  const browserPool = new BrowserPool({ headless: true, requestsPerMinute: 20 });
  const agentParser = new AgentParser();
  const cache = new CacheManager();

  try {
    // Validate with Zod
    const validatedParams = GetAgentSalesHistoryParamsSchema.parse(params);

    // Check cache first
    const cacheKey = `agent:sales:${validatedParams.agentId}:${validatedParams.months ?? 'all'}`;
    const cached = cache.get<readonly SalesTransaction[]>('agentSalesHistory', cacheKey);

    if (cached) {
      const statistics = calculateStatistics(cached);
      logger.info('Agent sales history cache hit', { agentId: validatedParams.agentId });
      return {
        status: 'success',
        transactions: cached,
        statistics
      };
    }

    const { BrokerPoolManager } = await import('../../scrapers/broker-pool.js');
    const brokerPool = new BrokerPoolManager();
    await brokerPool.loadBrokers();
    const brokers = brokerPool.getAllBrokers();

    if (brokers.length === 0) {
      return {
        status: 'error',
        transactions: [],
        statistics: null,
        message: 'No brokers available'
      };
    }

    const targetBroker = brokers[0];
    if (!targetBroker) {
      return {
        status: 'error',
        transactions: [],
        statistics: null,
        message: 'No target broker found'
      };
    }

    const brokerSource: BrokerSource = {
      id: targetBroker.id,
      name: 'Agent Sales History',
      baseUrl: targetBroker.url,
      searchUrl: `/agent/${validatedParams.agentId}/sales-history`,
      listingUrlPattern: /agent\/[^/]+\/sales-history/,
      enabled: true,
      rateLimit: 20,
      selectors: {
        listingCard: '.sale-card',
        price: '.sale-price',
        address: '.sale-address',
        beds: '.sale-beds',
        baths: '.sale-baths',
        sqft: '.sale-sqft',
        photo: '.sale-photo',
        detailsUrl: '.sale-details-link'
      }
    };

    const { page, release } = await browserPool.acquirePage(brokerSource);

    try {
      const salesUrl = `${brokerSource.baseUrl}${brokerSource.searchUrl}`;
      await page.goto(salesUrl, { waitUntil: 'networkidle', timeout: 30000 });

      logger.info('Scraping agent sales history page', { url: salesUrl, agentId: validatedParams.agentId });

      const transactions = await agentParser.parseAgentSalesHistory(page, validatedParams.agentId);
      const filteredTransactions = filterTransactionsByMonths(transactions, validatedParams.months);
      const statistics = calculateStatistics(filteredTransactions);

      cache.set('agentSalesHistory', cacheKey, filteredTransactions);

      brokerPool.recordSuccess(targetBroker.id);

      logger.info('Agent sales history retrieved', {
        agentId: validatedParams.agentId,
        total: transactions.length,
        filtered: filteredTransactions.length
      });

      return {
        status: 'success',
        transactions: filteredTransactions,
        statistics
      };
    } finally {
      await release();
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        status: 'error',
        transactions: [],
        statistics: null,
        message: `Validation error: ${error.errors.map(e => e.message).join(', ')}`
      };
    }

    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    logger.error('Agent sales history retrieval failed', {
      error: errorMessage,
      agentId: params.agentId
    });

    return {
      status: 'error',
      transactions: [],
      statistics: null,
      message: `Failed to retrieve sales history: ${errorMessage}`
    };
  } finally {
    await browserPool.cleanup();
  }
}

export const schema = {
  name: 'get_agent_sales_history',
  description: 'Get historical sales transactions and statistics for a specific agent',
  inputSchema: {
    type: 'object' as const,
    properties: {
      agentId: {
        type: 'string' as const,
        description: 'Unique agent identifier'
      },
      months: {
        type: 'number' as const,
        description: 'Optional: Filter transactions from last N months'
      }
    },
    required: ['agentId']
  }
};
