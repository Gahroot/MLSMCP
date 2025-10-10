/**
 * Type definitions for MCP server tools
 */

import { z } from 'zod';

/**
 * MCP tool categories
 */
export type ToolCategory =
  | 'search'
  | 'details'
  | 'location'
  | 'integrations'
  | 'cache'
  | 'admin';

/**
 * MCP tool definition
 */
export interface MCPTool {
  name: string;
  description: string;
  category: ToolCategory;
  inputSchema: z.ZodSchema;
  handler: (args: unknown) => Promise<unknown>;
}

/**
 * Tool execution result
 */
export interface ToolResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Tool execution context
 */
export interface ToolContext {
  toolName: string;
  startTime: number;
  requestId?: string;
}

/**
 * Search tool input
 */
export interface SearchToolInput {
  city?: string;
  state?: string;
  zipCode?: string;
  minPrice?: number;
  maxPrice?: number;
  beds?: number;
  baths?: number;
  propertyType?: string;
  status?: string;
  limit?: number;
}

/**
 * Listing details tool input
 */
export interface ListingDetailsToolInput {
  listingId: string;
  broker?: string;
  forceRefresh?: boolean;
}

/**
 * Location scores tool input
 */
export interface LocationScoresToolInput {
  address: string;
  city: string;
  state: string;
  zipCode: string;
}

/**
 * Cache management tool input
 */
export interface CacheManagementToolInput {
  action: 'clear' | 'stats' | 'flush' | 'get' | 'delete';
  key?: string;
  type?: string;
}

/**
 * Broker management tool input
 */
export interface BrokerManagementToolInput {
  action: 'list' | 'enable' | 'disable' | 'status';
  brokerId?: string;
}

/**
 * Zod schemas for validation
 */
export const SearchToolInputSchema = z.object({
  city: z.string().optional(),
  state: z.string().length(2).optional(),
  zipCode: z.string().optional(),
  minPrice: z.number().positive().optional(),
  maxPrice: z.number().positive().optional(),
  beds: z.number().nonnegative().optional(),
  baths: z.number().nonnegative().optional(),
  propertyType: z.string().optional(),
  status: z.string().optional(),
  limit: z.number().positive().max(100).optional(),
});

export const ListingDetailsToolInputSchema = z.object({
  listingId: z.string().min(1),
  broker: z.string().optional(),
  forceRefresh: z.boolean().optional(),
});

export const LocationScoresToolInputSchema = z.object({
  address: z.string().min(1),
  city: z.string().min(1),
  state: z.string().length(2),
  zipCode: z.string().min(5),
});

export const CacheManagementToolInputSchema = z.object({
  action: z.enum(['clear', 'stats', 'flush', 'get', 'delete']),
  key: z.string().optional(),
  type: z.string().optional(),
});

export const BrokerManagementToolInputSchema = z.object({
  action: z.enum(['list', 'enable', 'disable', 'status']),
  brokerId: z.string().optional(),
});
