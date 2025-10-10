/**
 * Calculate home affordability based on income and debt-to-income ratios
 * Uses standard 28/36 DTI rules:
 * - 28% rule: Housing costs should not exceed 28% of gross monthly income
 * - 36% rule: Total debt should not exceed 36% of gross monthly income
 */

export interface AffordabilityParams {
  annualIncome: number;
  monthlyDebts: number; // Car loans, student loans, credit cards, etc.
  downPaymentPercent: number; // e.g., 20 for 20%
  interestRate: number; // Annual rate as percentage
  loanTermYears: number;
  propertyTaxRate?: number; // Annual property tax as % of home value (e.g., 1.2)
  homeInsuranceRate?: number; // Annual insurance as % of home value (e.g., 0.5)
  hoaFees?: number; // Monthly HOA fees
}

export interface AffordabilityResult {
  maxHomePrice: number;
  maxMonthlyPayment: number;
  maxLoanAmount: number;
  requiredDownPayment: number;
  estimatedPropertyTax: number;
  estimatedInsurance: number;
  hoaFees: number;
  totalMonthlyHousing: number;
  frontEndRatio: number; // Housing costs / gross income
  backEndRatio: number; // Total debt / gross income
  recommendedRange: {
    conservative: number; // 25% front-end ratio
    moderate: number; // 28% front-end ratio
    aggressive: number; // 36% back-end ratio (accounting for other debts)
  };
}

/**
 * Calculate maximum affordable home price using DTI ratios
 */
export function getAffordability(params: AffordabilityParams): AffordabilityResult {
  const {
    annualIncome,
    monthlyDebts,
    downPaymentPercent,
    interestRate,
    loanTermYears,
    propertyTaxRate = 1.2,
    homeInsuranceRate = 0.5,
    hoaFees = 0
  } = params;

  // Validate inputs
  if (annualIncome <= 0) {
    throw new Error('Annual income must be greater than 0');
  }
  if (monthlyDebts < 0) {
    throw new Error('Monthly debts cannot be negative');
  }
  if (downPaymentPercent < 0 || downPaymentPercent > 100) {
    throw new Error('Down payment percent must be between 0 and 100');
  }
  if (interestRate < 0) {
    throw new Error('Interest rate must be non-negative');
  }
  if (loanTermYears <= 0) {
    throw new Error('Loan term must be greater than 0');
  }

  const grossMonthlyIncome = annualIncome / 12;

  // 28% rule: Max housing payment (PITI + HOA)
  const maxHousingPaymentFront = grossMonthlyIncome * 0.28;

  // 36% rule: Max total debt payment (PITI + HOA + other debts)
  const maxTotalDebtPayment = grossMonthlyIncome * 0.36;
  const maxHousingPaymentBack = maxTotalDebtPayment - monthlyDebts;

  // Use the more restrictive limit
  const maxMonthlyPayment = Math.min(maxHousingPaymentFront, maxHousingPaymentBack);

  if (maxMonthlyPayment <= 0) {
    throw new Error('Insufficient income to afford housing with current debt levels');
  }

  // Calculate max home price by working backwards from max payment
  // maxPayment = (P&I) + propertyTax/12 + insurance/12 + HOA
  // We need to solve for home price iteratively or use approximation

  const monthlyRate = interestRate / 100 / 12;
  const numberOfPayments = loanTermYears * 12;

  // Estimate max home price iteratively
  let homePrice = 0;
  let converged = false;
  const maxIterations = 100;
  let iteration = 0;

  // Start with rough estimate
  let estimatedPrice = maxMonthlyPayment * 200; // Rough starting point

  while (!converged && iteration < maxIterations) {
    const loanAmount = estimatedPrice * (1 - downPaymentPercent / 100);

    // Calculate P&I
    let principalAndInterest: number;
    if (monthlyRate === 0) {
      principalAndInterest = loanAmount / numberOfPayments;
    } else {
      principalAndInterest =
        (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, numberOfPayments)) /
        (Math.pow(1 + monthlyRate, numberOfPayments) - 1);
    }

    // Calculate monthly property tax and insurance
    const monthlyPropertyTax = (estimatedPrice * propertyTaxRate / 100) / 12;
    const monthlyInsurance = (estimatedPrice * homeInsuranceRate / 100) / 12;

    const totalMonthly = principalAndInterest + monthlyPropertyTax + monthlyInsurance + hoaFees;

    // Check if we're within tolerance
    const difference = Math.abs(totalMonthly - maxMonthlyPayment);
    if (difference < 1) {
      homePrice = estimatedPrice;
      converged = true;
    } else {
      // Adjust estimate
      const ratio = maxMonthlyPayment / totalMonthly;
      estimatedPrice = estimatedPrice * ratio;
    }

    iteration++;
  }

  if (!converged) {
    // Use final iteration value
    homePrice = estimatedPrice;
  }

  // Calculate final values
  const maxLoanAmount = homePrice * (1 - downPaymentPercent / 100);
  const requiredDownPayment = homePrice - maxLoanAmount;
  const estimatedPropertyTax = (homePrice * propertyTaxRate / 100) / 12;
  const estimatedInsurance = (homePrice * homeInsuranceRate / 100) / 12;

  // Calculate actual ratios
  const frontEndRatio = (maxMonthlyPayment / grossMonthlyIncome) * 100;
  const backEndRatio = ((maxMonthlyPayment + monthlyDebts) / grossMonthlyIncome) * 100;

  // Calculate recommended range
  const conservative = calculateMaxPriceForRatio(
    grossMonthlyIncome * 0.25,
    downPaymentPercent,
    interestRate,
    loanTermYears,
    propertyTaxRate,
    homeInsuranceRate,
    hoaFees
  );

  const moderate = homePrice; // Already calculated at 28%

  const aggressive = calculateMaxPriceForRatio(
    maxHousingPaymentBack,
    downPaymentPercent,
    interestRate,
    loanTermYears,
    propertyTaxRate,
    homeInsuranceRate,
    hoaFees
  );

  return {
    maxHomePrice: Math.round(homePrice),
    maxMonthlyPayment: Math.round(maxMonthlyPayment),
    maxLoanAmount: Math.round(maxLoanAmount),
    requiredDownPayment: Math.round(requiredDownPayment),
    estimatedPropertyTax: Math.round(estimatedPropertyTax),
    estimatedInsurance: Math.round(estimatedInsurance),
    hoaFees,
    totalMonthlyHousing: Math.round(maxMonthlyPayment),
    frontEndRatio: Math.round(frontEndRatio * 100) / 100,
    backEndRatio: Math.round(backEndRatio * 100) / 100,
    recommendedRange: {
      conservative: Math.round(conservative),
      moderate: Math.round(moderate),
      aggressive: Math.round(aggressive)
    }
  };
}

/**
 * Helper function to calculate max price for a given monthly payment
 */
function calculateMaxPriceForRatio(
  maxPayment: number,
  downPaymentPercent: number,
  interestRate: number,
  loanTermYears: number,
  propertyTaxRate: number,
  homeInsuranceRate: number,
  hoaFees: number
): number {
  const monthlyRate = interestRate / 100 / 12;
  const numberOfPayments = loanTermYears * 12;

  let estimatedPrice = maxPayment * 200;
  let converged = false;
  const maxIterations = 100;
  let iteration = 0;

  while (!converged && iteration < maxIterations) {
    const loanAmount = estimatedPrice * (1 - downPaymentPercent / 100);

    let principalAndInterest: number;
    if (monthlyRate === 0) {
      principalAndInterest = loanAmount / numberOfPayments;
    } else {
      principalAndInterest =
        (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, numberOfPayments)) /
        (Math.pow(1 + monthlyRate, numberOfPayments) - 1);
    }

    const monthlyPropertyTax = (estimatedPrice * propertyTaxRate / 100) / 12;
    const monthlyInsurance = (estimatedPrice * homeInsuranceRate / 100) / 12;
    const totalMonthly = principalAndInterest + monthlyPropertyTax + monthlyInsurance + hoaFees;

    const difference = Math.abs(totalMonthly - maxPayment);
    if (difference < 1) {
      converged = true;
      return estimatedPrice;
    }

    const ratio = maxPayment / totalMonthly;
    estimatedPrice = estimatedPrice * ratio;
    iteration++;
  }

  return estimatedPrice;
}

/**
 * Handler for MCP tool integration
 */
export async function getAffordabilityHandler(params: AffordabilityParams): Promise<{
  status: string;
  affordability: AffordabilityResult;
}> {
  const affordability = getAffordability(params);
  return {
    status: 'success',
    affordability
  };
}
