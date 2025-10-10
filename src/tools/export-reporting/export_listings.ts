/**
 * Export search results to CSV or JSON formats
 * Supports field selection and file writing
 */

import { promises as fs } from 'fs';
import { join } from 'path';

export type ExportFormat = 'csv' | 'json';

export interface Listing {
  address: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  sqft?: number;
  lotSize?: number;
  yearBuilt?: number;
  propertyType?: string;
  status?: string;
  daysOnMarket?: number;
  mlsNumber?: string;
  description?: string;
  features?: string[];
  imageUrls?: string[];
  [key: string]: unknown; // Allow additional fields
}

export interface ExportParams {
  listings: Listing[];
  format: ExportFormat;
  outputPath?: string; // If not provided, returns in memory
  fields?: string[]; // Specific fields to include (if not specified, include all)
}

export interface ExportResult {
  format: ExportFormat;
  recordCount: number;
  filePath?: string;
  data?: string; // In-memory data if no outputPath provided
  fields: string[];
}

/**
 * Convert listings to CSV format
 */
function convertToCSV(listings: Listing[], fields: string[]): string {
  if (listings.length === 0) {
    return '';
  }

  // CSV header
  const header = fields.map(field => escapeCSVField(field)).join(',');

  // CSV rows
  const rows = listings.map(listing => {
    return fields.map(field => {
      const value = listing[field];
      return escapeCSVField(formatValue(value));
    }).join(',');
  });

  return [header, ...rows].join('\n');
}

/**
 * Escape CSV field (handle commas, quotes, newlines)
 */
function escapeCSVField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Format value for CSV
 */
function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return value.join('; ');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Convert listings to JSON format
 */
function convertToJSON(listings: Listing[], fields: string[]): string {
  // Filter listings to only include specified fields
  const filteredListings = listings.map(listing => {
    const filtered: Record<string, unknown> = {};
    for (const field of fields) {
      if (field in listing) {
        filtered[field] = listing[field];
      }
    }
    return filtered;
  });

  return JSON.stringify(filteredListings, null, 2);
}

/**
 * Get all unique fields from listings
 */
function getAllFields(listings: Listing[]): string[] {
  const fieldSet = new Set<string>();

  for (const listing of listings) {
    for (const key of Object.keys(listing)) {
      fieldSet.add(key);
    }
  }

  return Array.from(fieldSet).sort();
}

/**
 * Export listings to specified format
 */
export async function exportListings(params: ExportParams): Promise<ExportResult> {
  const { listings, format, outputPath, fields } = params;

  if (listings.length === 0) {
    throw new Error('No listings to export');
  }

  // Determine fields to include
  const allFields = getAllFields(listings);
  const selectedFields = fields && fields.length > 0 ? fields : allFields;

  // Validate selected fields exist
  for (const field of selectedFields) {
    if (!allFields.includes(field)) {
      throw new Error(`Field '${field}' not found in listings`);
    }
  }

  // Convert to specified format
  let data: string;
  if (format === 'csv') {
    data = convertToCSV(listings, selectedFields);
  } else if (format === 'json') {
    data = convertToJSON(listings, selectedFields);
  } else {
    throw new Error(`Unsupported format: ${format}`);
  }

  // Write to file if path provided
  if (outputPath) {
    // Ensure directory exists
    const dir = join(outputPath, '..');
    await fs.mkdir(dir, { recursive: true });

    // Write file
    await fs.writeFile(outputPath, data, 'utf-8');

    const result: ExportResult = {
      format,
      recordCount: listings.length,
      fields: selectedFields
    };
    result.filePath = outputPath;
    return result;
  }

  const result: ExportResult = {
    format,
    recordCount: listings.length,
    fields: selectedFields
  };
  result.data = data;
  return result;
}

/**
 * Handler for MCP tool integration
 */
export async function exportListingsHandler(params: ExportParams): Promise<{
  status: string;
  export: ExportResult;
}> {
  const exportResult = await exportListings(params);
  return {
    status: 'success',
    export: exportResult
  };
}
