/**
 * Generate Comparative Market Analysis (CMA) Report
 * Analyzes comparable properties to determine market value and trends
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import type { Listing } from './export_listings.js';

export type ReportFormat = 'json' | 'html';

export interface CMAParams {
  subjectProperty: Listing;
  comparables: Listing[];
  format: ReportFormat;
  outputPath?: string;
}

export interface PriceTrend {
  averagePrice: number;
  medianPrice: number;
  pricePerSqft: number;
  priceRange: { min: number; max: number };
}

export interface MarketStats {
  totalComps: number;
  averageDaysOnMarket: number;
  priceAdjustment: number; // Suggested adjustment % from average
  marketCondition: 'hot' | 'balanced' | 'slow';
}

export interface ComparableAnalysis {
  address: string;
  price: number;
  pricePerSqft: number;
  similarityScore: number; // 0-100
  adjustments: {
    sqftDifference: number;
    bedroomDifference: number;
    bathroomDifference: number;
    ageDifference: number;
    adjustedPrice: number;
  };
}

export interface CMAReport {
  subjectProperty: Listing;
  estimatedValue: {
    low: number;
    mid: number;
    high: number;
    recommended: number;
  };
  priceTrends: PriceTrend;
  marketStats: MarketStats;
  comparables: ComparableAnalysis[];
  generatedAt: string;
}

export interface CMAResult {
  format: ReportFormat;
  filePath?: string;
  report: CMAReport;
  data?: string; // HTML or JSON string if no outputPath
}

/**
 * Calculate similarity score between subject and comparable
 */
function calculateSimilarity(subject: Listing, comp: Listing): number {
  let score = 100;

  // Bedroom difference penalty (max 20 points)
  const bedroomDiff = Math.abs(subject.bedrooms - comp.bedrooms);
  score -= Math.min(bedroomDiff * 10, 20);

  // Bathroom difference penalty (max 15 points)
  const bathroomDiff = Math.abs(subject.bathrooms - comp.bathrooms);
  score -= Math.min(bathroomDiff * 7.5, 15);

  // Square footage difference penalty (max 25 points)
  if (subject.sqft && comp.sqft) {
    const sqftDiffPct = Math.abs(subject.sqft - comp.sqft) / subject.sqft;
    score -= Math.min(sqftDiffPct * 100, 25);
  }

  // Age difference penalty (max 15 points)
  if (subject.yearBuilt && comp.yearBuilt) {
    const ageDiff = Math.abs(subject.yearBuilt - comp.yearBuilt);
    score -= Math.min(ageDiff / 2, 15);
  }

  // Property type mismatch penalty (25 points)
  if (subject.propertyType && comp.propertyType && subject.propertyType !== comp.propertyType) {
    score -= 25;
  }

  return Math.max(0, score);
}

/**
 * Calculate price adjustments for comparable
 */
function calculateAdjustments(subject: Listing, comp: Listing): ComparableAnalysis['adjustments'] {
  let adjustedPrice = comp.price;

  // Sqft adjustment ($100 per sqft difference)
  const sqftDifference = (subject.sqft ?? 0) - (comp.sqft ?? 0);
  const sqftAdjustment = sqftDifference * 100;
  adjustedPrice += sqftAdjustment;

  // Bedroom adjustment ($15,000 per bedroom)
  const bedroomDifference = subject.bedrooms - comp.bedrooms;
  const bedroomAdjustment = bedroomDifference * 15000;
  adjustedPrice += bedroomAdjustment;

  // Bathroom adjustment ($10,000 per bathroom)
  const bathroomDifference = subject.bathrooms - comp.bathrooms;
  const bathroomAdjustment = bathroomDifference * 10000;
  adjustedPrice += bathroomAdjustment;

  // Age adjustment ($1,000 per year difference)
  const ageDifference = (subject.yearBuilt ?? 0) - (comp.yearBuilt ?? 0);
  const ageAdjustment = ageDifference * 1000;
  adjustedPrice += ageAdjustment;

  return {
    sqftDifference,
    bedroomDifference,
    bathroomDifference,
    ageDifference,
    adjustedPrice
  };
}

/**
 * Generate CMA report
 */
export async function generateCMAReport(params: CMAParams): Promise<CMAResult> {
  const { subjectProperty, comparables, format, outputPath } = params;

  if (comparables.length === 0) {
    throw new Error('At least one comparable property is required');
  }

  // Analyze each comparable
  const compAnalyses: ComparableAnalysis[] = comparables.map(comp => {
    const similarityScore = calculateSimilarity(subjectProperty, comp);
    const adjustments = calculateAdjustments(subjectProperty, comp);
    const pricePerSqft = comp.sqft ? comp.price / comp.sqft : 0;

    return {
      address: comp.address,
      price: comp.price,
      pricePerSqft,
      similarityScore,
      adjustments
    };
  });

  // Sort by similarity score (highest first)
  compAnalyses.sort((a, b) => b.similarityScore - a.similarityScore);

  // Calculate price trends
  const prices = comparables.map(c => c.price);
  const pricesPerSqft = comparables
    .filter(c => c.sqft && c.sqft > 0)
    .map(c => c.price / (c.sqft ?? 1));

  const averagePrice = prices.reduce((sum, p) => sum + p, 0) / prices.length;
  const medianPrice = calculateMedian(prices);
  const avgPricePerSqft = pricesPerSqft.length > 0
    ? pricesPerSqft.reduce((sum, p) => sum + p, 0) / pricesPerSqft.length
    : 0;

  const priceTrends: PriceTrend = {
    averagePrice,
    medianPrice,
    pricePerSqft: avgPricePerSqft,
    priceRange: {
      min: Math.min(...prices),
      max: Math.max(...prices)
    }
  };

  // Calculate market stats
  const daysOnMarket = comparables
    .filter(c => c.daysOnMarket !== undefined)
    .map(c => c.daysOnMarket ?? 0);

  const averageDaysOnMarket = daysOnMarket.length > 0
    ? daysOnMarket.reduce((sum, d) => sum + d, 0) / daysOnMarket.length
    : 0;

  // Determine market condition based on days on market
  let marketCondition: MarketStats['marketCondition'];
  if (averageDaysOnMarket < 30) {
    marketCondition = 'hot';
  } else if (averageDaysOnMarket < 60) {
    marketCondition = 'balanced';
  } else {
    marketCondition = 'slow';
  }

  // Calculate weighted average of adjusted prices (weighted by similarity)
  const totalWeight = compAnalyses.reduce((sum, comp) => sum + comp.similarityScore, 0);
  const weightedValue = compAnalyses.reduce(
    (sum, comp) => sum + (comp.adjustments.adjustedPrice * comp.similarityScore),
    0
  ) / totalWeight;

  const marketStats: MarketStats = {
    totalComps: comparables.length,
    averageDaysOnMarket,
    priceAdjustment: ((weightedValue - averagePrice) / averagePrice) * 100,
    marketCondition
  };

  // Estimate value range
  const estimatedValue = {
    low: Math.round(weightedValue * 0.95),
    mid: Math.round(weightedValue),
    high: Math.round(weightedValue * 1.05),
    recommended: Math.round(weightedValue)
  };

  const report: CMAReport = {
    subjectProperty,
    estimatedValue,
    priceTrends,
    marketStats,
    comparables: compAnalyses,
    generatedAt: new Date().toISOString()
  };

  // Generate output based on format
  let data: string;
  if (format === 'json') {
    data = JSON.stringify(report, null, 2);
  } else if (format === 'html') {
    data = generateHTMLReport(report);
  } else {
    throw new Error(`Unsupported format: ${format}`);
  }

  // Write to file if path provided
  if (outputPath) {
    const dir = join(outputPath, '..');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(outputPath, data, 'utf-8');

    const result: CMAResult = {
      format,
      report
    };
    result.filePath = outputPath;
    return result;
  }

  const result: CMAResult = {
    format,
    report
  };
  result.data = data;
  return result;
}

/**
 * Calculate median value
 */
function calculateMedian(numbers: number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  }

  return sorted[mid] ?? 0;
}

/**
 * Generate HTML report
 */
function generateHTMLReport(report: CMAReport): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CMA Report - ${report.subjectProperty.address}</title>
  <style>
    body { font-family: Arial, sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; }
    h1, h2 { color: #333; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
    th { background-color: #4CAF50; color: white; }
    .value-box { background: #f4f4f4; padding: 20px; margin: 20px 0; border-radius: 5px; }
    .metric { display: inline-block; margin: 10px 20px 10px 0; }
    .metric-label { font-weight: bold; color: #666; }
    .metric-value { font-size: 1.5em; color: #4CAF50; }
    .hot { color: #ff5722; }
    .balanced { color: #4CAF50; }
    .slow { color: #2196F3; }
  </style>
</head>
<body>
  <h1>Comparative Market Analysis</h1>
  <p><strong>Subject Property:</strong> ${report.subjectProperty.address}</p>
  <p><strong>Generated:</strong> ${new Date(report.generatedAt).toLocaleString()}</p>

  <div class="value-box">
    <h2>Estimated Value</h2>
    <div class="metric">
      <div class="metric-label">Low</div>
      <div class="metric-value">$${report.estimatedValue.low.toLocaleString()}</div>
    </div>
    <div class="metric">
      <div class="metric-label">Recommended</div>
      <div class="metric-value">$${report.estimatedValue.recommended.toLocaleString()}</div>
    </div>
    <div class="metric">
      <div class="metric-label">High</div>
      <div class="metric-value">$${report.estimatedValue.high.toLocaleString()}</div>
    </div>
  </div>

  <h2>Market Statistics</h2>
  <div class="metric">
    <div class="metric-label">Market Condition</div>
    <div class="metric-value ${report.marketStats.marketCondition}">${report.marketStats.marketCondition.toUpperCase()}</div>
  </div>
  <div class="metric">
    <div class="metric-label">Avg. Days on Market</div>
    <div class="metric-value">${Math.round(report.marketStats.averageDaysOnMarket)}</div>
  </div>
  <div class="metric">
    <div class="metric-label">Total Comparables</div>
    <div class="metric-value">${report.marketStats.totalComps}</div>
  </div>

  <h2>Price Trends</h2>
  <div class="metric">
    <div class="metric-label">Average Price</div>
    <div class="metric-value">$${Math.round(report.priceTrends.averagePrice).toLocaleString()}</div>
  </div>
  <div class="metric">
    <div class="metric-label">Median Price</div>
    <div class="metric-value">$${Math.round(report.priceTrends.medianPrice).toLocaleString()}</div>
  </div>
  <div class="metric">
    <div class="metric-label">Avg. Price/SqFt</div>
    <div class="metric-value">$${Math.round(report.priceTrends.pricePerSqft)}</div>
  </div>

  <h2>Comparable Properties</h2>
  <table>
    <thead>
      <tr>
        <th>Address</th>
        <th>Price</th>
        <th>Price/SqFt</th>
        <th>Similarity</th>
        <th>Adjusted Price</th>
      </tr>
    </thead>
    <tbody>
      ${report.comparables.map(comp => `
        <tr>
          <td>${comp.address}</td>
          <td>$${comp.price.toLocaleString()}</td>
          <td>$${Math.round(comp.pricePerSqft)}</td>
          <td>${Math.round(comp.similarityScore)}%</td>
          <td>$${Math.round(comp.adjustments.adjustedPrice).toLocaleString()}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
</body>
</html>`;
}

/**
 * Handler for MCP tool integration
 */
export async function generateCMAReportHandler(params: CMAParams): Promise<{
  status: string;
  cma: CMAResult;
}> {
  const cma = await generateCMAReport(params);
  return {
    status: 'success',
    cma
  };
}
