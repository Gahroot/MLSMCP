/**
 * Compare multiple loan scenarios side-by-side
 * Useful for comparing different interest rates, terms, or down payments
 */

import { calculateMortgage, type MortgageParams, type MortgageBreakdown } from './calculate_mortgage.js';

export interface LoanScenario extends MortgageParams {
  scenarioName: string;
}

export interface ScenarioComparison {
  scenarioName: string;
  homePrice: number;
  downPayment: number;
  downPaymentPercent: number;
  loanAmount: number;
  interestRate: number;
  loanTermYears: number;
  monthlyPayment: number;
  totalInterestPaid: number;
  totalPaid: number;
  breakdown: MortgageBreakdown;
}

export interface ComparisonResult {
  scenarios: ScenarioComparison[];
  bestScenario: {
    lowestMonthlyPayment: string;
    lowestTotalInterest: string;
    lowestTotalPaid: string;
  };
  differentials: {
    monthlyPaymentRange: { min: number; max: number; difference: number };
    totalInterestRange: { min: number; max: number; difference: number };
    totalPaidRange: { min: number; max: number; difference: number };
  };
}

/**
 * Compare multiple loan scenarios
 */
export function compareFinancing(scenarios: LoanScenario[]): ComparisonResult {
  if (scenarios.length === 0) {
    throw new Error('At least one scenario is required');
  }

  if (scenarios.length > 10) {
    throw new Error('Maximum 10 scenarios allowed for comparison');
  }

  // Validate unique scenario names
  const names = new Set<string>();
  for (const scenario of scenarios) {
    if (names.has(scenario.scenarioName)) {
      throw new Error(`Duplicate scenario name: ${scenario.scenarioName}`);
    }
    names.add(scenario.scenarioName);
  }

  // Calculate breakdown for each scenario
  const comparisons: ScenarioComparison[] = scenarios.map((scenario) => {
    const breakdown = calculateMortgage(scenario);

    return {
      scenarioName: scenario.scenarioName,
      homePrice: scenario.homePrice,
      downPayment: scenario.downPayment,
      downPaymentPercent: breakdown.downPaymentPercent,
      loanAmount: breakdown.loanAmount,
      interestRate: scenario.interestRate,
      loanTermYears: scenario.loanTermYears,
      monthlyPayment: breakdown.totalMonthly,
      totalInterestPaid: breakdown.totalInterestPaid,
      totalPaid: breakdown.totalPaid,
      breakdown
    };
  });

  // Find best scenarios
  let lowestMonthlyPayment = comparisons[0];
  let lowestTotalInterest = comparisons[0];
  let lowestTotalPaid = comparisons[0];

  let minMonthly = comparisons[0]?.monthlyPayment ?? Infinity;
  let maxMonthly = comparisons[0]?.monthlyPayment ?? -Infinity;
  let minInterest = comparisons[0]?.totalInterestPaid ?? Infinity;
  let maxInterest = comparisons[0]?.totalInterestPaid ?? -Infinity;
  let minPaid = comparisons[0]?.totalPaid ?? Infinity;
  let maxPaid = comparisons[0]?.totalPaid ?? -Infinity;

  for (const comparison of comparisons) {
    // Track best scenarios
    if (comparison.monthlyPayment < (lowestMonthlyPayment?.monthlyPayment ?? Infinity)) {
      lowestMonthlyPayment = comparison;
    }
    if (comparison.totalInterestPaid < (lowestTotalInterest?.totalInterestPaid ?? Infinity)) {
      lowestTotalInterest = comparison;
    }
    if (comparison.totalPaid < (lowestTotalPaid?.totalPaid ?? Infinity)) {
      lowestTotalPaid = comparison;
    }

    // Track ranges
    minMonthly = Math.min(minMonthly, comparison.monthlyPayment);
    maxMonthly = Math.max(maxMonthly, comparison.monthlyPayment);
    minInterest = Math.min(minInterest, comparison.totalInterestPaid);
    maxInterest = Math.max(maxInterest, comparison.totalInterestPaid);
    minPaid = Math.min(minPaid, comparison.totalPaid);
    maxPaid = Math.max(maxPaid, comparison.totalPaid);
  }

  return {
    scenarios: comparisons,
    bestScenario: {
      lowestMonthlyPayment: lowestMonthlyPayment?.scenarioName ?? '',
      lowestTotalInterest: lowestTotalInterest?.scenarioName ?? '',
      lowestTotalPaid: lowestTotalPaid?.scenarioName ?? ''
    },
    differentials: {
      monthlyPaymentRange: {
        min: Math.round(minMonthly),
        max: Math.round(maxMonthly),
        difference: Math.round(maxMonthly - minMonthly)
      },
      totalInterestRange: {
        min: Math.round(minInterest),
        max: Math.round(maxInterest),
        difference: Math.round(maxInterest - minInterest)
      },
      totalPaidRange: {
        min: Math.round(minPaid),
        max: Math.round(maxPaid),
        difference: Math.round(maxPaid - minPaid)
      }
    }
  };
}

/**
 * Handler for MCP tool integration
 */
export async function compareFinancingHandler(params: {
  scenarios: LoanScenario[];
}): Promise<{
  status: string;
  comparison: ComparisonResult;
}> {
  const comparison = compareFinancing(params.scenarios);
  return {
    status: 'success',
    comparison
  };
}
