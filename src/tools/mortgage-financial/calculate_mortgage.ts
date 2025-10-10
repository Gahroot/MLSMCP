/**
 * Mortgage payment calculator with full breakdown
 * Formula: M = P[r(1+r)^n]/[(1+r)^n-1]
 * Where: M = monthly payment, P = principal, r = monthly rate, n = number of payments
 */

export interface MortgageParams {
  homePrice: number;
  downPayment: number;
  interestRate: number; // Annual rate as percentage (e.g., 6.5)
  loanTermYears: number;
  propertyTax?: number; // Annual property tax
  homeInsurance?: number; // Annual home insurance
  hoaFees?: number; // Monthly HOA fees
  pmi?: number; // Monthly PMI if down payment < 20%
}

export interface MortgageBreakdown {
  principal: number;
  interest: number;
  propertyTax: number;
  homeInsurance: number;
  hoaFees: number;
  pmi: number;
  totalMonthly: number;
  loanAmount: number;
  downPaymentPercent: number;
  totalInterestPaid: number;
  totalPaid: number;
}

/**
 * Calculate monthly mortgage payment with full breakdown
 */
export function calculateMortgage(params: MortgageParams): MortgageBreakdown {
  const {
    homePrice,
    downPayment,
    interestRate,
    loanTermYears,
    propertyTax = 0,
    homeInsurance = 0,
    hoaFees = 0,
    pmi = 0
  } = params;

  // Validate inputs
  if (homePrice <= 0) {
    throw new Error('Home price must be greater than 0');
  }
  if (downPayment < 0 || downPayment > homePrice) {
    throw new Error('Down payment must be between 0 and home price');
  }
  if (interestRate < 0) {
    throw new Error('Interest rate must be non-negative');
  }
  if (loanTermYears <= 0) {
    throw new Error('Loan term must be greater than 0');
  }

  const loanAmount = homePrice - downPayment;
  const downPaymentPercent = (downPayment / homePrice) * 100;

  // Calculate monthly principal + interest using amortization formula
  const monthlyRate = interestRate / 100 / 12;
  const numberOfPayments = loanTermYears * 12;

  let principalAndInterest: number;
  if (monthlyRate === 0) {
    // Handle 0% interest rate
    principalAndInterest = loanAmount / numberOfPayments;
  } else {
    const numerator = loanAmount * monthlyRate * Math.pow(1 + monthlyRate, numberOfPayments);
    const denominator = Math.pow(1 + monthlyRate, numberOfPayments) - 1;
    principalAndInterest = numerator / denominator;
  }

  // Calculate average monthly principal and interest portions
  const totalInterestPaid = (principalAndInterest * numberOfPayments) - loanAmount;
  const averagePrincipal = loanAmount / numberOfPayments;
  const averageInterest = totalInterestPaid / numberOfPayments;

  // Monthly additional costs
  const monthlyPropertyTax = propertyTax / 12;
  const monthlyHomeInsurance = homeInsurance / 12;
  const monthlyPmi = pmi;
  const monthlyHoa = hoaFees;

  const totalMonthly =
    principalAndInterest +
    monthlyPropertyTax +
    monthlyHomeInsurance +
    monthlyHoa +
    monthlyPmi;

  const totalPaid = (principalAndInterest * numberOfPayments) +
    (monthlyPropertyTax * numberOfPayments) +
    (monthlyHomeInsurance * numberOfPayments) +
    (monthlyHoa * numberOfPayments) +
    (monthlyPmi * numberOfPayments);

  return {
    principal: averagePrincipal,
    interest: averageInterest,
    propertyTax: monthlyPropertyTax,
    homeInsurance: monthlyHomeInsurance,
    hoaFees: monthlyHoa,
    pmi: monthlyPmi,
    totalMonthly,
    loanAmount,
    downPaymentPercent,
    totalInterestPaid,
    totalPaid
  };
}

/**
 * Handler for MCP tool integration
 */
export async function calculateMortgageHandler(params: MortgageParams): Promise<{
  status: string;
  breakdown: MortgageBreakdown;
}> {
  const breakdown = calculateMortgage(params);
  return {
    status: 'success',
    breakdown
  };
}
