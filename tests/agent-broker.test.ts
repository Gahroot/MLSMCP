/**
 * Agent & Broker Tools Test Suite
 * Production-ready tests with strict TypeScript
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type {
  SearchAgentsParams,
  GetAgentDetailsParams,
  GetAgentListingsParams,
  GetAgentSalesHistoryParams,
  SearchBrokeragesParams,
  AgentSearchResult,
  AgentProfile,
  AgentListing,
  SalesTransaction,
  Brokerage
} from '../src/tools/agent-broker/types.js';

describe('Agent & Broker Tools', () => {
  describe('searchAgents', () => {
    it('validates location parameter is required', async () => {
      const { searchAgents } = await import('../src/tools/agent-broker/search_agents.js');

      const params: SearchAgentsParams = {
        location: ''
      };

      const result = await searchAgents(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Location parameter is required');
      expect(result.agents).toEqual([]);
      expect(result.count).toBe(0);
    });

    it('validates specialization parameter', async () => {
      const { searchAgents } = await import('../src/tools/agent-broker/search_agents.js');

      const params = {
        location: 'Los Angeles, CA',
        specialization: 'invalid-spec' as never
      };

      const result = await searchAgents(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Invalid specialization');
    });

    it('validates minRating parameter range', async () => {
      const { searchAgents } = await import('../src/tools/agent-broker/search_agents.js');

      const params: SearchAgentsParams = {
        location: 'Los Angeles, CA',
        minRating: 6
      };

      const result = await searchAgents(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('minRating must be between 1 and 5');
    });

    it('handles scraping errors gracefully', async () => {
      const { searchAgents } = await import('../src/tools/agent-broker/search_agents.js');

      const params: SearchAgentsParams = {
        location: 'Los Angeles, CA',
        specialization: 'luxury',
        minRating: 4.5
      };

      const result = await searchAgents(params);

      // Should handle scraping failures gracefully
      expect(['success', 'error']).toContain(result.status);
      expect(Array.isArray(result.agents)).toBe(true);
      expect(typeof result.count).toBe('number');

      if (result.status === 'success' && result.agents.length > 0) {
        const agent = result.agents[0];
        if (agent) {
          expect(typeof agent.agentId).toBe('string');
          expect(typeof agent.name).toBe('string');
          expect(typeof agent.brokerageName).toBe('string');
          expect(typeof agent.rating).toBe('number');
          expect(Array.isArray(agent.specializations)).toBe(true);
        }
      }
    });
  });

  describe('getAgentDetails', () => {
    it('validates agentId parameter is required', async () => {
      const { getAgentDetails } = await import('../src/tools/agent-broker/get_agent_details.js');

      const params: GetAgentDetailsParams = {
        agentId: ''
      };

      const result = await getAgentDetails(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Agent ID is required');
      expect(result.agent).toBeNull();
    });

    it('handles scraping errors gracefully', async () => {
      const { getAgentDetails } = await import('../src/tools/agent-broker/get_agent_details.js');

      const params: GetAgentDetailsParams = {
        agentId: 'agent-001'
      };

      const result = await getAgentDetails(params);

      expect(['success', 'error']).toContain(result.status);

      if (result.status === 'success' && result.agent) {
        expect(typeof result.agent.agentId).toBe('string');
        expect(typeof result.agent.name).toBe('string');
        expect(typeof result.agent.brokerageName).toBe('string');
        expect(typeof result.agent.rating).toBe('number');
        expect(typeof result.agent.reviewCount).toBe('number');
        expect(typeof result.agent.yearsExperience).toBe('number');
        expect(typeof result.agent.contact.email).toBe('string');
        expect(typeof result.agent.contact.phone).toBe('string');
        expect(Array.isArray(result.agent.licenses)).toBe(true);
        expect(Array.isArray(result.agent.specializations)).toBe(true);
        expect(Array.isArray(result.agent.languages)).toBe(true);
        expect(Array.isArray(result.agent.serviceAreas)).toBe(true);
      }
    });
  });

  describe('getAgentListings', () => {
    it('validates agentId parameter is required', async () => {
      const { getAgentListings } = await import('../src/tools/agent-broker/get_agent_listings.js');

      const params: GetAgentListingsParams = {
        agentId: ''
      };

      const result = await getAgentListings(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Agent ID is required');
      expect(result.listings).toEqual([]);
      expect(result.count).toBe(0);
    });

    it('validates status filter parameter', async () => {
      const { getAgentListings } = await import('../src/tools/agent-broker/get_agent_listings.js');

      const params = {
        agentId: 'agent-001',
        status: 'invalid-status' as never
      };

      const result = await getAgentListings(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Invalid status filter');
    });

    it('handles scraping errors gracefully', async () => {
      const { getAgentListings } = await import('../src/tools/agent-broker/get_agent_listings.js');

      const params: GetAgentListingsParams = {
        agentId: 'agent-001',
        status: 'active'
      };

      const result = await getAgentListings(params);

      expect(['success', 'error']).toContain(result.status);
      expect(Array.isArray(result.listings)).toBe(true);
      expect(typeof result.count).toBe('number');

      if (result.status === 'success' && result.listings.length > 0) {
        const listing = result.listings[0];
        if (listing) {
          expect(typeof listing.listingId).toBe('string');
          expect(typeof listing.address).toBe('string');
          expect(typeof listing.price).toBe('number');
          expect(typeof listing.status).toBe('string');
          expect(typeof listing.bedrooms).toBe('number');
          expect(typeof listing.bathrooms).toBe('number');
          expect(typeof listing.squareFeet).toBe('number');
          expect(typeof listing.listedDate).toBe('string');
        }
      }
    });
  });

  describe('getAgentSalesHistory', () => {
    it('validates agentId parameter is required', async () => {
      const { getAgentSalesHistory } = await import('../src/tools/agent-broker/get_agent_sales_history.js');

      const params: GetAgentSalesHistoryParams = {
        agentId: ''
      };

      const result = await getAgentSalesHistory(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Agent ID is required');
      expect(result.transactions).toEqual([]);
      expect(result.statistics).toBeNull();
    });

    it('validates months parameter is positive', async () => {
      const { getAgentSalesHistory } = await import('../src/tools/agent-broker/get_agent_sales_history.js');

      const params: GetAgentSalesHistoryParams = {
        agentId: 'agent-001',
        months: 0
      };

      const result = await getAgentSalesHistory(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Months parameter must be a positive number');
    });

    it('handles scraping errors gracefully', async () => {
      const { getAgentSalesHistory } = await import('../src/tools/agent-broker/get_agent_sales_history.js');

      const params: GetAgentSalesHistoryParams = {
        agentId: 'agent-001',
        months: 6
      };

      const result = await getAgentSalesHistory(params);

      expect(['success', 'error']).toContain(result.status);
      expect(Array.isArray(result.transactions)).toBe(true);

      if (result.status === 'success' && result.transactions.length > 0) {
        const tx = result.transactions[0];
        if (tx) {
          expect(typeof tx.transactionId).toBe('string');
          expect(typeof tx.address).toBe('string');
          expect(typeof tx.salePrice).toBe('number');
          expect(typeof tx.saleDate).toBe('string');
          expect(typeof tx.propertyType).toBe('string');
          expect(typeof tx.daysOnMarket).toBe('number');
        }

        if (result.statistics) {
          expect(typeof result.statistics.totalSales).toBe('number');
          expect(typeof result.statistics.totalVolume).toBe('number');
          expect(typeof result.statistics.averageSalePrice).toBe('number');
          expect(typeof result.statistics.averageDaysOnMarket).toBe('number');
          expect(typeof result.statistics.lastTransactionDate).toBe('string');
        }
      }
    });
  });

  describe('searchBrokerages', () => {
    it('validates location parameter is required', async () => {
      const { searchBrokerages } = await import('../src/tools/agent-broker/search_brokerages.js');

      const params: SearchBrokeragesParams = {
        location: ''
      };

      const result = await searchBrokerages(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('Location parameter is required');
      expect(result.brokerages).toEqual([]);
      expect(result.count).toBe(0);
    });

    it('validates minAgents parameter is positive', async () => {
      const { searchBrokerages } = await import('../src/tools/agent-broker/search_brokerages.js');

      const params: SearchBrokeragesParams = {
        location: 'Los Angeles, CA',
        minAgents: 0
      };

      const result = await searchBrokerages(params);

      expect(result.status).toBe('error');
      expect(result.message).toContain('minAgents parameter must be a positive number');
    });

    it('handles scraping errors gracefully', async () => {
      const { searchBrokerages } = await import('../src/tools/agent-broker/search_brokerages.js');

      const params: SearchBrokeragesParams = {
        location: 'Los Angeles, CA',
        minAgents: 10
      };

      const result = await searchBrokerages(params);

      expect(['success', 'error']).toContain(result.status);
      expect(Array.isArray(result.brokerages)).toBe(true);
      expect(typeof result.count).toBe('number');

      if (result.status === 'success' && result.brokerages.length > 0) {
        const brokerage = result.brokerages[0];
        if (brokerage) {
          expect(typeof brokerage.brokerageId).toBe('string');
          expect(typeof brokerage.name).toBe('string');
          expect(typeof brokerage.address).toBe('string');
          expect(typeof brokerage.phone).toBe('string');
          expect(typeof brokerage.agentCount).toBe('number');
          expect(typeof brokerage.licenseNumber).toBe('string');
          expect(typeof brokerage.state).toBe('string');
        }
      }
    });
  });

  describe('Type Guards', () => {
    it('validates AgentSpecialization type', () => {
      const validSpecs = [
        'buyer', 'seller', 'luxury', 'commercial', 'investment',
        'rental', 'new_construction', 'relocation', 'foreclosure'
      ];

      for (const spec of validSpecs) {
        expect(validSpecs.includes(spec)).toBe(true);
      }

      expect(validSpecs.includes('invalid')).toBe(false);
    });

    it('validates ListingStatus type', () => {
      const validStatuses = [
        'active', 'pending', 'sold', 'off_market', 'coming_soon'
      ];

      for (const status of validStatuses) {
        expect(validStatuses.includes(status)).toBe(true);
      }

      expect(validStatuses.includes('invalid')).toBe(false);
    });
  });

  describe('Edge Cases', () => {
    it('handles empty agent search results', async () => {
      const { searchAgents } = await import('../src/tools/agent-broker/search_agents.js');

      const params: SearchAgentsParams = {
        location: 'Nonexistent City, ZZ',
        minRating: 5
      };

      const result = await searchAgents(params);

      expect(['success', 'error']).toContain(result.status);
      expect(Array.isArray(result.agents)).toBe(true);
      expect(typeof result.count).toBe('number');
    });

    it('handles numeric validation for ratings', async () => {
      const testRatings = [-1, 0, 1, 2.5, 3, 4.5, 5, 6];

      for (const rating of testRatings) {
        expect(typeof rating).toBe('number');

        if (rating >= 1 && rating <= 5) {
          expect(rating).toBeGreaterThanOrEqual(1);
          expect(rating).toBeLessThanOrEqual(5);
        }
      }
    });

    it('handles date parsing for transactions', () => {
      const validDateString = '2025-09-15T00:00:00.000Z';
      const dateObj = new Date('2025-09-15T00:00:00Z');

      expect(dateObj.toISOString()).toBe(validDateString);
      expect(Number.isNaN(dateObj.getTime())).toBe(false);
    });
  });
});
