import { describe, it, expect } from 'vitest';
import { calculateMortgage } from '../src/tools/mortgage-financial/calculate_mortgage.js';
import { getAffordability } from '../src/tools/mortgage-financial/get_affordability.js';
import { compareFinancing } from '../src/tools/mortgage-financial/compare_financing.js';

describe('Mortgage Calculator', () => {
  it('calculates monthly payment correctly', () => {
    const result = calculateMortgage({
      homePrice: 500000,
      downPayment: 100000,
      interestRate: 6.5,
      loanTermYears: 30
    });

    expect(result.loanAmount).toBe(400000);
    expect(result.downPaymentPercent).toBe(20);
    expect(result.totalMonthly).toBeGreaterThan(2000);
    expect(result.totalMonthly).toBeLessThan(3000);
  });

  it('handles zero interest rate', () => {
    const result = calculateMortgage({
      homePrice: 300000,
      downPayment: 60000,
      interestRate: 0,
      loanTermYears: 30
    });

    expect(result.loanAmount).toBe(240000);
    expect(result.totalInterestPaid).toBe(0);
    expect(result.principal).toBeCloseTo(240000 / 360, 2);
  });

  it('includes property tax and insurance in total', () => {
    const result = calculateMortgage({
      homePrice: 400000,
      downPayment: 80000,
      interestRate: 6.0,
      loanTermYears: 30,
      propertyTax: 6000,
      homeInsurance: 1200,
      hoaFees: 200
    });

    expect(result.propertyTax).toBe(500);
    expect(result.homeInsurance).toBe(100);
    expect(result.hoaFees).toBe(200);
    expect(result.totalMonthly).toBeGreaterThan(result.principal + result.interest);
  });

  it('validates input parameters', () => {
    expect(() => calculateMortgage({
      homePrice: 0,
      downPayment: 0,
      interestRate: 6.5,
      loanTermYears: 30
    })).toThrow('Home price must be greater than 0');

    expect(() => calculateMortgage({
      homePrice: 500000,
      downPayment: 600000,
      interestRate: 6.5,
      loanTermYears: 30
    })).toThrow('Down payment must be between 0 and home price');

    expect(() => calculateMortgage({
      homePrice: 500000,
      downPayment: 100000,
      interestRate: -1,
      loanTermYears: 30
    })).toThrow('Interest rate must be non-negative');
  });
});

describe('Affordability Calculator', () => {
  it('calculates max home price based on income', () => {
    const result = getAffordability({
      annualIncome: 100000,
      monthlyDebts: 500,
      downPaymentPercent: 20,
      interestRate: 6.5,
      loanTermYears: 30
    });

    expect(result.maxHomePrice).toBeGreaterThan(0);
    expect(result.requiredDownPayment).toBe(result.maxHomePrice * 0.2);
    expect(result.maxLoanAmount).toBe(result.maxHomePrice * 0.8);
    expect(result.frontEndRatio).toBeLessThanOrEqual(28);
    expect(result.backEndRatio).toBeLessThanOrEqual(36);
  });

  it('accounts for existing debts in 36% rule', () => {
    const highDebt = getAffordability({
      annualIncome: 100000,
      monthlyDebts: 2000,
      downPaymentPercent: 20,
      interestRate: 6.5,
      loanTermYears: 30
    });

    const lowDebt = getAffordability({
      annualIncome: 100000,
      monthlyDebts: 200,
      downPaymentPercent: 20,
      interestRate: 6.5,
      loanTermYears: 30
    });

    expect(lowDebt.maxHomePrice).toBeGreaterThan(highDebt.maxHomePrice);
  });

  it('provides recommended price range', () => {
    const result = getAffordability({
      annualIncome: 80000,
      monthlyDebts: 400,
      downPaymentPercent: 10,
      interestRate: 7.0,
      loanTermYears: 30
    });

    expect(result.recommendedRange.conservative).toBeLessThan(result.recommendedRange.moderate);
    expect(result.recommendedRange.moderate).toBeLessThanOrEqual(result.recommendedRange.aggressive);
  });

  it('validates input parameters', () => {
    expect(() => getAffordability({
      annualIncome: 0,
      monthlyDebts: 0,
      downPaymentPercent: 20,
      interestRate: 6.5,
      loanTermYears: 30
    })).toThrow('Annual income must be greater than 0');

    expect(() => getAffordability({
      annualIncome: 100000,
      monthlyDebts: -100,
      downPaymentPercent: 20,
      interestRate: 6.5,
      loanTermYears: 30
    })).toThrow('Monthly debts cannot be negative');
  });
});

describe('Financing Comparison', () => {
  it('compares multiple loan scenarios', () => {
    const result = compareFinancing([
      {
        scenarioName: '30-year fixed',
        homePrice: 400000,
        downPayment: 80000,
        interestRate: 6.5,
        loanTermYears: 30
      },
      {
        scenarioName: '15-year fixed',
        homePrice: 400000,
        downPayment: 80000,
        interestRate: 6.0,
        loanTermYears: 15
      }
    ]);

    expect(result.scenarios).toHaveLength(2);
    expect(result.bestScenario.lowestTotalInterest).toBe('15-year fixed');
  });

  it('identifies best scenarios across metrics', () => {
    const result = compareFinancing([
      {
        scenarioName: 'Scenario A',
        homePrice: 500000,
        downPayment: 100000,
        interestRate: 6.5,
        loanTermYears: 30
      },
      {
        scenarioName: 'Scenario B',
        homePrice: 500000,
        downPayment: 150000,
        interestRate: 6.0,
        loanTermYears: 30
      },
      {
        scenarioName: 'Scenario C',
        homePrice: 500000,
        downPayment: 100000,
        interestRate: 6.5,
        loanTermYears: 15
      }
    ]);

    expect(result.bestScenario.lowestMonthlyPayment).toBeTruthy();
    expect(result.bestScenario.lowestTotalInterest).toBeTruthy();
    expect(result.bestScenario.lowestTotalPaid).toBeTruthy();
  });

  it('calculates differentials correctly', () => {
    const result = compareFinancing([
      {
        scenarioName: 'Low rate',
        homePrice: 300000,
        downPayment: 60000,
        interestRate: 5.0,
        loanTermYears: 30
      },
      {
        scenarioName: 'High rate',
        homePrice: 300000,
        downPayment: 60000,
        interestRate: 7.5,
        loanTermYears: 30
      }
    ]);

    expect(result.differentials.monthlyPaymentRange.difference).toBeGreaterThan(0);
    expect(result.differentials.totalInterestRange.difference).toBeGreaterThan(0);
    expect(result.differentials.monthlyPaymentRange.max).toBeGreaterThan(
      result.differentials.monthlyPaymentRange.min
    );
  });

  it('validates scenario requirements', () => {
    expect(() => compareFinancing([])).toThrow('At least one scenario is required');

    expect(() => compareFinancing([
      { scenarioName: 'Duplicate', homePrice: 300000, downPayment: 60000, interestRate: 6.5, loanTermYears: 30 },
      { scenarioName: 'Duplicate', homePrice: 300000, downPayment: 60000, interestRate: 7.0, loanTermYears: 30 }
    ])).toThrow('Duplicate scenario name');
  });

  it('enforces maximum scenario limit', () => {
    const scenarios = Array.from({ length: 11 }, (_, i) => ({
      scenarioName: `Scenario ${i}`,
      homePrice: 300000,
      downPayment: 60000,
      interestRate: 6.5,
      loanTermYears: 30
    }));

    expect(() => compareFinancing(scenarios)).toThrow('Maximum 10 scenarios allowed');
  });
});
