/**
 * Property Details Tools - Barrel Export
 * Centralized exports for all property detail tools
 */

export {
	getPropertyFeatures,
	PropertyFeaturesInputSchema,
	type PropertyFeaturesInput,
} from './get_property_features.js';

export {
	getPropertyTaxes,
	PropertyTaxesInputSchema,
	type PropertyTaxesInput,
	calculateEffectiveTaxRate,
	estimateFutureTax,
} from './get_property_taxes.js';

export {
	getSchoolInfo,
	SchoolInfoInputSchema,
	type SchoolInfoInput,
	calculateSchoolQualityScore,
	fetchGreatSchoolsData,
} from './get_school_info.js';

export {
	getNeighborhoodInfo,
	NeighborhoodInfoInputSchema,
	type NeighborhoodInfoInput,
	calculateNeighborhoodScore,
	fetchWalkScoreData,
} from './get_neighborhood_info.js';

export {
	getHoaInfo,
	HoaInfoInputSchema,
	type HoaInfoInput,
	calculateHoaFeeBurden,
	calculateTotalMonthlyCost,
	validateHoaInfo,
} from './get_hoa_info.js';
