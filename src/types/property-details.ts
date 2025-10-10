/**
 * Property Details Types
 * Type-safe interfaces for property detail tools
 */

// ===== Property Features =====

export interface PropertyFeatures {
	listingId: string;
	interior: InteriorFeatures;
	exterior: ExteriorFeatures;
	appliances: Appliance[];
	amenities: Amenity[];
	lot: LotDetails;
	parking: ParkingDetails;
}

export interface InteriorFeatures {
	totalRooms?: number;
	bedrooms: number;
	bathrooms: number;
	squareFeet?: number;
	flooring?: string[];
	cooling?: string[];
	heating?: string[];
	fireplaces?: number;
	basement?: string;
	attic?: string;
}

export interface ExteriorFeatures {
	construction?: string;
	roof?: string;
	foundation?: string;
	siding?: string;
	pool?: boolean;
	spa?: boolean;
	deck?: boolean;
	patio?: boolean;
	fence?: boolean;
}

export interface Appliance {
	name: string;
	included: boolean;
	condition?: 'new' | 'excellent' | 'good' | 'fair' | 'poor';
}

export interface Amenity {
	name: string;
	type: 'interior' | 'exterior' | 'community';
	description?: string;
}

export interface LotDetails {
	size?: number;
	sizeUnit?: 'sqft' | 'acres';
	description?: string;
	zoning?: string;
	topography?: string;
}

export interface ParkingDetails {
	spaces?: number;
	type?: string[];
	covered?: boolean;
	garage?: boolean;
	garageSpaces?: number;
}

// ===== Property Taxes =====

export interface PropertyTaxInfo {
	listingId: string;
	annualTax: number;
	taxYear: number;
	assessedValue?: number;
	history: TaxHistoryEntry[];
	assessment: AssessmentDetails;
}

export interface TaxHistoryEntry {
	year: number;
	amount: number;
	assessedValue?: number;
}

export interface AssessmentDetails {
	landValue?: number;
	improvementValue?: number;
	totalValue?: number;
	assessmentDate?: string;
	taxRate?: number;
}

// ===== School Information =====

export interface SchoolInfo {
	listingId: string;
	district: SchoolDistrict;
	schools: School[];
	boundaries: SchoolBoundaries;
}

export interface SchoolDistrict {
	name: string;
	rating?: number;
	contact?: string;
	website?: string;
}

export interface School {
	name: string;
	type: 'elementary' | 'middle' | 'high' | 'private' | 'charter';
	grades?: string;
	distance?: number;
	distanceUnit?: 'miles' | 'km';
	rating?: number;
	students?: number;
	teacherRatio?: string;
	address?: string;
	// Prepared for GreatSchools integration
	greatSchoolsId?: string;
	greatSchoolsRating?: number;
}

export interface SchoolBoundaries {
	elementary?: string;
	middle?: string;
	high?: string;
}

// ===== Neighborhood Information =====

export interface NeighborhoodInfo {
	location: string;
	demographics: Demographics;
	crime: CrimeStats;
	walkability: WalkabilityScore;
	amenities: NeighborhoodAmenity[];
	transportation: TransportationInfo;
}

export interface Demographics {
	population?: number;
	medianAge?: number;
	medianIncome?: number;
	homeownershipRate?: number;
	educationLevel?: Record<string, number>;
	racialComposition?: Record<string, number>;
}

export interface CrimeStats {
	overallScore?: number;
	violent?: number;
	property?: number;
	comparison?: 'lower' | 'average' | 'higher';
	source?: string;
	lastUpdated?: string;
}

export interface WalkabilityScore {
	score?: number;
	description?: string;
	transitScore?: number;
	bikeScore?: number;
	// Prepared for WalkScore API integration
	walkScoreApiData?: unknown;
}

export interface NeighborhoodAmenity {
	name: string;
	type: string;
	distance?: number;
	distanceUnit?: 'miles' | 'km';
}

export interface TransportationInfo {
	publicTransit?: string[];
	highways?: string[];
	airports?: Array<{
		name: string;
		distance: number;
	}>;
}

// ===== HOA Information =====

export interface HoaInfo {
	listingId: string;
	hasHoa: boolean;
	hoaName?: string;
	monthlyFee?: number;
	annualFee?: number;
	feeIncludes?: string[];
	contact?: HoaContact;
	rules?: HoaRule[];
	amenities?: string[];
}

export interface HoaContact {
	name?: string;
	phone?: string;
	email?: string;
	website?: string;
	managementCompany?: string;
}

export interface HoaRule {
	category: string;
	description: string;
	restrictions?: string[];
}

// ===== Common Input/Output Types =====

export interface PropertyDetailsInput {
	listingId: string;
}

export interface LocationInput {
	location: string;
}

export interface PropertyDetailsResponse<T> {
	success: boolean;
	data?: T;
	error?: string;
	source: 'listing_data' | 'external_api' | 'cached';
	lastUpdated?: string;
}
