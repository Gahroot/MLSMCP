/**
 * Statistical utility functions for market analysis
 * Zero tolerance for type safety - all functions use strict TypeScript
 */

/**
 * Calculate median of number array
 * Handles empty arrays and odd/even lengths
 */
export function median(values: readonly number[]): number {
  if (values.length === 0) {
    return NaN;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  }

  return sorted[mid] ?? 0;
}

/**
 * Calculate average of number array
 */
export function average(values: readonly number[]): number {
  if (values.length === 0) {
    return NaN;
  }

  const sum = values.reduce((acc, val) => acc + val, 0);
  return sum / values.length;
}

/**
 * Calculate percentile of number array
 * @param values - Array of numbers
 * @param percentile - Percentile to calculate (0-100)
 */
export function percentile(values: readonly number[], percentile: number): number {
  if (values.length === 0 || percentile < 0 || percentile > 100) {
    return NaN;
  }

  const sorted = [...values].sort((a, b) => a - b);
  const index = (percentile / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index % 1;

  if (lower === upper) {
    return sorted[lower] ?? 0;
  }

  return ((sorted[lower] ?? 0) * (1 - weight)) + ((sorted[upper] ?? 0) * weight);
}

/**
 * Count occurrences in array by predicate
 */
export function countBy<T>(
  items: readonly T[],
  predicate: (item: T) => boolean
): number {
  return items.filter(predicate).length;
}

/**
 * Group items by key function
 */
export function groupBy<T, K extends string | number>(
  items: readonly T[],
  keyFn: (item: T) => K
): Record<K, T[]> {
  const groups = {} as Record<K, T[]>;

  for (const item of items) {
    const key = keyFn(item);
    const existing = groups[key];
    if (existing) {
      existing.push(item);
    } else {
      groups[key] = [item];
    }
  }

  return groups;
}

/**
 * Calculate standard deviation
 */
export function standardDeviation(values: readonly number[]): number {
  if (values.length === 0) {
    return NaN;
  }

  const avg = average(values);
  const squareDiffs = values.map(val => Math.pow(val - avg, 2));
  const avgSquareDiff = average(squareDiffs);

  return Math.sqrt(avgSquareDiff);
}

/**
 * Calculate coefficient of variation (CV) for similarity scoring
 * Lower CV = more similar values
 */
export function coefficientOfVariation(values: readonly number[]): number {
  if (values.length === 0) {
    return NaN;
  }

  const avg = average(values);
  if (avg === 0) {
    return 0;
  }

  const stdDev = standardDeviation(values);
  return stdDev / avg;
}

/**
 * Calculate year-over-year percentage change
 */
export function percentageChange(oldValue: number, newValue: number): number {
  if (oldValue === 0) {
    return 0;
  }

  return ((newValue - oldValue) / oldValue) * 100;
}

/**
 * Determine trend direction from array of values
 * Uses linear regression slope to determine increasing/decreasing/stable
 */
export function determineTrend(values: readonly number[]): 'increasing' | 'decreasing' | 'stable' {
  if (values.length < 2) {
    return 'stable';
  }

  // Calculate linear regression slope
  const n = values.length;
  const xValues = Array.from({ length: n }, (_, i) => i);

  const xMean = average(xValues);
  const yMean = average(values);

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i++) {
    const x = xValues[i] ?? 0;
    const y = values[i] ?? 0;
    numerator += (x - xMean) * (y - yMean);
    denominator += Math.pow(x - xMean, 2);
  }

  if (denominator === 0) {
    return 'stable';
  }

  const slope = numerator / denominator;

  // Threshold: 1% of mean per time period
  const threshold = Math.abs(yMean) * 0.01;

  if (slope > threshold) {
    return 'increasing';
  }
  if (slope < -threshold) {
    return 'decreasing';
  }
  return 'stable';
}
