/**
 * Type definitions for Agent & Broker MCP tools
 * Strict TypeScript 5.9+ with zero tolerance for any types
 */

/**
 * Agent specialization types
 */
export type AgentSpecialization =
  | 'buyer'
  | 'seller'
  | 'luxury'
  | 'commercial'
  | 'investment'
  | 'rental'
  | 'new_construction'
  | 'relocation'
  | 'foreclosure';

/**
 * Listing status types
 */
export type ListingStatus =
  | 'active'
  | 'pending'
  | 'sold'
  | 'off_market'
  | 'coming_soon';

/**
 * Agent license information
 */
export interface AgentLicense {
  readonly licenseNumber: string;
  readonly state: string;
  readonly expirationDate: string;
  readonly status: 'active' | 'inactive' | 'expired';
}

/**
 * Agent review structure
 */
export interface AgentReview {
  readonly reviewId: string;
  readonly rating: number; // 1-5
  readonly text: string;
  readonly author: string;
  readonly date: string;
  readonly verified: boolean;
}

/**
 * Agent contact information
 */
export interface AgentContact {
  readonly email: string;
  readonly phone: string;
  readonly website?: string;
  readonly address?: string;
}

/**
 * Simplified listing for agent listings array
 */
export interface AgentListing {
  readonly listingId: string;
  readonly address: string;
  readonly price: number;
  readonly status: ListingStatus;
  readonly bedrooms: number;
  readonly bathrooms: number;
  readonly squareFeet: number;
  readonly listedDate: string;
}

/**
 * Sales transaction record
 */
export interface SalesTransaction {
  readonly transactionId: string;
  readonly address: string;
  readonly salePrice: number;
  readonly saleDate: string;
  readonly propertyType: string;
  readonly daysOnMarket: number;
}

/**
 * Sales history statistics
 */
export interface SalesStatistics {
  readonly totalSales: number;
  readonly totalVolume: number;
  readonly averageSalePrice: number;
  readonly averageDaysOnMarket: number;
  readonly lastTransactionDate: string;
}

/**
 * Full agent profile with all details
 */
export interface AgentProfile {
  readonly agentId: string;
  readonly name: string;
  readonly brokerageName: string;
  readonly specializations: readonly AgentSpecialization[];
  readonly rating: number; // 1-5
  readonly reviewCount: number;
  readonly yearsExperience: number;
  readonly contact: AgentContact;
  readonly licenses: readonly AgentLicense[];
  readonly bio?: string;
  readonly languages: readonly string[];
  readonly serviceAreas: readonly string[];
}

/**
 * Condensed agent search result
 */
export interface AgentSearchResult {
  readonly agentId: string;
  readonly name: string;
  readonly brokerageName: string;
  readonly rating: number;
  readonly reviewCount: number;
  readonly specializations: readonly AgentSpecialization[];
  readonly location: string;
  readonly phone: string;
}

/**
 * Brokerage information
 */
export interface Brokerage {
  readonly brokerageId: string;
  readonly name: string;
  readonly address: string;
  readonly phone: string;
  readonly email?: string;
  readonly website?: string;
  readonly agentCount: number;
  readonly licenseNumber: string;
  readonly state: string;
}

/**
 * Search agents input parameters
 */
export interface SearchAgentsParams {
  readonly location: string;
  readonly specialization?: AgentSpecialization;
  readonly minRating?: number;
}

/**
 * Get agent details input parameters
 */
export interface GetAgentDetailsParams {
  readonly agentId: string;
}

/**
 * Get agent listings input parameters
 */
export interface GetAgentListingsParams {
  readonly agentId: string;
  readonly status?: ListingStatus;
}

/**
 * Get agent sales history input parameters
 */
export interface GetAgentSalesHistoryParams {
  readonly agentId: string;
  readonly months?: number;
}

/**
 * Search brokerages input parameters
 */
export interface SearchBrokeragesParams {
  readonly location: string;
  readonly minAgents?: number;
}

/**
 * Search agents response
 */
export interface SearchAgentsResponse {
  readonly status: 'success' | 'error';
  readonly agents: readonly AgentSearchResult[];
  readonly count: number;
  readonly message?: string;
}

/**
 * Get agent details response
 */
export interface GetAgentDetailsResponse {
  readonly status: 'success' | 'error';
  readonly agent: AgentProfile | null;
  readonly message?: string;
}

/**
 * Get agent listings response
 */
export interface GetAgentListingsResponse {
  readonly status: 'success' | 'error';
  readonly listings: readonly AgentListing[];
  readonly count: number;
  readonly message?: string;
}

/**
 * Get agent sales history response
 */
export interface GetAgentSalesHistoryResponse {
  readonly status: 'success' | 'error';
  readonly transactions: readonly SalesTransaction[];
  readonly statistics: SalesStatistics | null;
  readonly message?: string;
}

/**
 * Search brokerages response
 */
export interface SearchBrokeragesResponse {
  readonly status: 'success' | 'error';
  readonly brokerages: readonly Brokerage[];
  readonly count: number;
  readonly message?: string;
}
