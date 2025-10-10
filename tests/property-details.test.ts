/**
 * Property Details Tools Tests
 * Comprehensive test suite for all 5 property detail tools
 */

import { describe, it, expect } from 'vitest';
import { getPropertyFeatures, PropertyFeaturesInputSchema } from '../src/tools/property-details/get_property_features.js';
import { getPropertyTaxes, PropertyTaxesInputSchema, calculateEffectiveTaxRate, estimateFutureTax } from '../src/tools/property-details/get_property_taxes.js';
import { getSchoolInfo, SchoolInfoInputSchema, calculateSchoolQualityScore } from '../src/tools/property-details/get_school_info.js';
import { getNeighborhoodInfo, NeighborhoodInfoInputSchema, calculateNeighborhoodScore } from '../src/tools/property-details/get_neighborhood_info.js';
import { getHoaInfo, HoaInfoInputSchema, calculateHoaFeeBurden, calculateTotalMonthlyCost, validateHoaInfo } from '../src/tools/property-details/get_hoa_info.js';

describe('Property Features Tool', () => {
	describe('Input Validation', () => {
		it('should validate correct input', () => {
			const input = { listingId: 'TEST123' };
			const result = PropertyFeaturesInputSchema.safeParse(input);
			expect(result.success).toBe(true);
		});

		it('should reject empty listing ID', () => {
			const input = { listingId: '' };
			const result = PropertyFeaturesInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});

		it('should reject missing listing ID', () => {
			const input = {};
			const result = PropertyFeaturesInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});
	});

	describe('Feature Extraction', () => {
		it('should return property features with all sections', async () => {
			const result = await getPropertyFeatures({ listingId: 'TEST123' });

			expect(result.success).toBe(true);
			expect(result.data).toBeDefined();
			expect(result.data?.listingId).toBe('TEST123');
			expect(result.data?.interior).toBeDefined();
			expect(result.data?.exterior).toBeDefined();
			expect(result.data?.appliances).toBeDefined();
			expect(result.data?.amenities).toBeDefined();
			expect(result.data?.lot).toBeDefined();
			expect(result.data?.parking).toBeDefined();
		});

		it('should extract interior features', async () => {
			const result = await getPropertyFeatures({ listingId: 'TEST123' });

			expect(result.data?.interior.bedrooms).toBeGreaterThan(0);
			expect(result.data?.interior.bathrooms).toBeGreaterThan(0);
			expect(result.data?.interior.squareFeet).toBeGreaterThan(0);
		});

		it('should extract appliances as array', async () => {
			const result = await getPropertyFeatures({ listingId: 'TEST123' });

			expect(Array.isArray(result.data?.appliances)).toBe(true);
			expect(result.data?.appliances.length).toBeGreaterThan(0);
		});

		it('should extract amenities with types', async () => {
			const result = await getPropertyFeatures({ listingId: 'TEST123' });

			expect(Array.isArray(result.data?.amenities)).toBe(true);
			const amenity = result.data?.amenities[0];
			expect(amenity?.type).toMatch(/interior|exterior|community/);
		});
	});
});

describe('Property Taxes Tool', () => {
	describe('Input Validation', () => {
		it('should validate correct input', () => {
			const input = { listingId: 'TEST123' };
			const result = PropertyTaxesInputSchema.safeParse(input);
			expect(result.success).toBe(true);
		});

		it('should reject empty listing ID', () => {
			const input = { listingId: '' };
			const result = PropertyTaxesInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});
	});

	describe('Tax Information Extraction', () => {
		it('should return tax info with required fields', async () => {
			const result = await getPropertyTaxes({ listingId: 'TEST123' });

			expect(result.success).toBe(true);
			expect(result.data).toBeDefined();
			expect(result.data?.listingId).toBe('TEST123');
			expect(result.data?.annualTax).toBeGreaterThan(0);
			expect(result.data?.taxYear).toBeGreaterThan(2000);
		});

		it('should extract tax history', async () => {
			const result = await getPropertyTaxes({ listingId: 'TEST123' });

			expect(Array.isArray(result.data?.history)).toBe(true);
			expect(result.data?.history.length).toBeGreaterThan(0);

			const entry = result.data?.history[0];
			expect(entry?.year).toBeGreaterThan(2000);
			expect(entry?.amount).toBeGreaterThan(0);
		});

		it('should extract assessment details', async () => {
			const result = await getPropertyTaxes({ listingId: 'TEST123' });

			expect(result.data?.assessment).toBeDefined();
			expect(result.data?.assessment.landValue).toBeGreaterThan(0);
			expect(result.data?.assessment.improvementValue).toBeGreaterThan(0);
			expect(result.data?.assessment.totalValue).toBeGreaterThan(0);
		});
	});

	describe('Tax Calculations', () => {
		it('should calculate effective tax rate', () => {
			const rate = calculateEffectiveTaxRate(4250, 385000);
			expect(rate).toBeCloseTo(1.104, 2);
		});

		it('should handle zero assessed value', () => {
			const rate = calculateEffectiveTaxRate(4250, 0);
			expect(rate).toBe(0);
		});

		it('should estimate future tax based on new assessment', () => {
			const futureTax = estimateFutureTax(4250, 385000, 400000);
			expect(futureTax).toBeGreaterThan(4250);
			expect(futureTax).toBe(4416);
		});

		it('should handle zero current assessment in estimation', () => {
			const futureTax = estimateFutureTax(4250, 0, 400000);
			expect(futureTax).toBe(4250);
		});
	});
});

describe('School Info Tool', () => {
	describe('Input Validation', () => {
		it('should validate correct input', () => {
			const input = { listingId: 'TEST123' };
			const result = SchoolInfoInputSchema.safeParse(input);
			expect(result.success).toBe(true);
		});

		it('should reject empty listing ID', () => {
			const input = { listingId: '' };
			const result = SchoolInfoInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});
	});

	describe('School Information Extraction', () => {
		it('should return school info with all sections', async () => {
			const result = await getSchoolInfo({ listingId: 'TEST123' });

			expect(result.success).toBe(true);
			expect(result.data).toBeDefined();
			expect(result.data?.listingId).toBe('TEST123');
			expect(result.data?.district).toBeDefined();
			expect(result.data?.schools).toBeDefined();
			expect(result.data?.boundaries).toBeDefined();
		});

		it('should extract school district', async () => {
			const result = await getSchoolInfo({ listingId: 'TEST123' });

			expect(result.data?.district.name).toBeDefined();
			expect(typeof result.data?.district.name).toBe('string');
		});

		it('should extract nearby schools', async () => {
			const result = await getSchoolInfo({ listingId: 'TEST123' });

			expect(Array.isArray(result.data?.schools)).toBe(true);
			expect(result.data?.schools.length).toBeGreaterThan(0);

			const school = result.data?.schools[0];
			expect(school?.name).toBeDefined();
			expect(school?.type).toMatch(/elementary|middle|high|private|charter/);
		});

		it('should include GreatSchools integration fields', async () => {
			const result = await getSchoolInfo({ listingId: 'TEST123' });

			const publicSchool = result.data?.schools.find(s => s.type !== 'private');
			expect(publicSchool?.greatSchoolsId).toBeDefined();
			expect(publicSchool?.greatSchoolsRating).toBeDefined();
		});

		it('should extract school boundaries', async () => {
			const result = await getSchoolInfo({ listingId: 'TEST123' });

			expect(result.data?.boundaries.elementary).toBeDefined();
			expect(result.data?.boundaries.middle).toBeDefined();
			expect(result.data?.boundaries.high).toBeDefined();
		});
	});

	describe('School Quality Score', () => {
		it('should calculate weighted school quality score', () => {
			const schools = [
				{ name: 'Elementary', type: 'elementary' as const, rating: 8 },
				{ name: 'Middle', type: 'middle' as const, rating: 7 },
				{ name: 'High', type: 'high' as const, rating: 9 },
			];

			const score = calculateSchoolQualityScore(schools);
			// Weighted: (8 * 0.3) + (7 * 0.3) + (9 * 0.4) = 8.1
			expect(score).toBeCloseTo(8.1, 1);
		});

		it('should handle empty schools array', () => {
			const score = calculateSchoolQualityScore([]);
			expect(score).toBe(0);
		});

		it('should ignore private schools in quality calculation', () => {
			const schools = [
				{ name: 'Elementary', type: 'elementary' as const, rating: 8 },
				{ name: 'Private', type: 'private' as const, rating: 10 },
			];

			const score = calculateSchoolQualityScore(schools);
			// Only elementary counts: (8 * 0.3) / 0.3 = 8
			expect(score).toBe(8);
		});
	});
});

describe('Neighborhood Info Tool', () => {
	describe('Input Validation', () => {
		it('should validate correct input', () => {
			const input = { location: 'San Francisco, CA' };
			const result = NeighborhoodInfoInputSchema.safeParse(input);
			expect(result.success).toBe(true);
		});

		it('should reject empty location', () => {
			const input = { location: '' };
			const result = NeighborhoodInfoInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});

		it('should reject missing location', () => {
			const input = {};
			const result = NeighborhoodInfoInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});
	});

	describe('Neighborhood Information Extraction', () => {
		it('should return neighborhood info with all sections', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });

			expect(result.success).toBe(true);
			expect(result.data).toBeDefined();
			expect(result.data?.location).toBe('San Francisco, CA');
			expect(result.data?.demographics).toBeDefined();
			expect(result.data?.crime).toBeDefined();
			expect(result.data?.walkability).toBeDefined();
			expect(result.data?.amenities).toBeDefined();
			expect(result.data?.transportation).toBeDefined();
		});

		it('should extract demographics', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });

			expect(result.data?.demographics.population).toBeGreaterThan(0);
			expect(result.data?.demographics.medianIncome).toBeGreaterThan(0);
		});

		it('should extract crime statistics', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });

			expect(result.data?.crime.overallScore).toBeDefined();
			expect(result.data?.crime.comparison).toMatch(/lower|average|higher/);
		});

		it('should include walkability score with WalkScore integration fields', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });

			expect(result.data?.walkability.score).toBeDefined();
			expect(result.data?.walkability.description).toBeDefined();
		});

		it('should extract amenities', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });

			expect(Array.isArray(result.data?.amenities)).toBe(true);
			expect(result.data?.amenities.length).toBeGreaterThan(0);

			const amenity = result.data?.amenities[0];
			expect(amenity?.name).toBeDefined();
			expect(amenity?.type).toBeDefined();
		});

		it('should extract transportation info', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });

			expect(result.data?.transportation).toBeDefined();
			expect(Array.isArray(result.data?.transportation.airports)).toBe(true);
		});
	});

	describe('Neighborhood Score Calculation', () => {
		it('should calculate overall neighborhood score', async () => {
			const result = await getNeighborhoodInfo({ location: 'San Francisco, CA' });
			const score = calculateNeighborhoodScore(result.data!);

			expect(score).toBeGreaterThan(0);
			expect(score).toBeLessThanOrEqual(100);
		});
	});
});

describe('HOA Info Tool', () => {
	describe('Input Validation', () => {
		it('should validate correct input', () => {
			const input = { listingId: 'TEST123' };
			const result = HoaInfoInputSchema.safeParse(input);
			expect(result.success).toBe(true);
		});

		it('should reject empty listing ID', () => {
			const input = { listingId: '' };
			const result = HoaInfoInputSchema.safeParse(input);
			expect(result.success).toBe(false);
		});
	});

	describe('HOA Information Extraction', () => {
		it('should return HOA info with hasHoa flag', async () => {
			const result = await getHoaInfo({ listingId: 'TEST123' });

			expect(result.success).toBe(true);
			expect(result.data).toBeDefined();
			expect(result.data?.listingId).toBe('TEST123');
			expect(typeof result.data?.hasHoa).toBe('boolean');
		});

		it('should extract full HOA details when HOA exists', async () => {
			const result = await getHoaInfo({ listingId: 'TEST123' });

			if (result.data?.hasHoa) {
				expect(result.data.hoaName).toBeDefined();
				expect(result.data.monthlyFee).toBeGreaterThan(0);
				expect(Array.isArray(result.data.feeIncludes)).toBe(true);
			}
		});

		it('should extract HOA contact information', async () => {
			const result = await getHoaInfo({ listingId: 'TEST123' });

			if (result.data?.hasHoa && result.data.contact) {
				expect(result.data.contact.name).toBeDefined();
			}
		});

		it('should extract HOA rules', async () => {
			const result = await getHoaInfo({ listingId: 'TEST123' });

			if (result.data?.hasHoa) {
				expect(Array.isArray(result.data.rules)).toBe(true);
				if (result.data.rules && result.data.rules.length > 0) {
					const rule = result.data.rules[0];
					if (rule !== undefined) {
						expect(rule.category).toBeDefined();
						expect(rule.description).toBeDefined();
					}
				}
			}
		});

		it('should extract HOA amenities', async () => {
			const result = await getHoaInfo({ listingId: 'TEST123' });

			if (result.data?.hasHoa) {
				expect(Array.isArray(result.data.amenities)).toBe(true);
			}
		});
	});

	describe('HOA Calculations', () => {
		it('should calculate HOA fee burden as percentage', () => {
			const burden = calculateHoaFeeBurden(250, 500000);
			expect(burden).toBeCloseTo(0.6, 1);
		});

		it('should handle zero home price', () => {
			const burden = calculateHoaFeeBurden(250, 0);
			expect(burden).toBe(0);
		});

		it('should calculate total monthly housing cost', () => {
			const total = calculateTotalMonthlyCost(2000, 4800, 1200, 250);
			expect(total).toBe(2000 + 400 + 100 + 250);
		});

		it('should validate HOA info completeness', async () => {
			const result = await getHoaInfo({ listingId: 'TEST123' });
			const validation = validateHoaInfo(result.data!);

			expect(validation.isComplete).toBeDefined();
			expect(Array.isArray(validation.missingFields)).toBe(true);
		});

		it('should return complete validation for no HOA', () => {
			const validation = validateHoaInfo({ listingId: 'TEST123', hasHoa: false });
			expect(validation.isComplete).toBe(true);
			expect(validation.missingFields.length).toBe(0);
		});
	});
});
