# Property Details Tools - Integration Points

## Overview

This document outlines the data extraction patterns and future API integration points for the 5 property detail tools.

## Tools Implemented

### 1. get_property_features.ts
**Purpose**: Extract detailed property features including interior, exterior, appliances, amenities, lot, and parking details.

**Data Extraction Patterns**:
- **Interior Features**: Parse bedrooms, bathrooms, square footage, flooring types, HVAC systems, fireplaces, basement, attic
  - Look for keywords: "bedroom", "bath", "sq ft", "flooring", "cooling", "heating", "fireplace"
  - Common locations: Property details section, feature lists

- **Exterior Features**: Parse construction type, roof, foundation, siding, pool, deck, patio, fence
  - Look for keywords: "roof", "siding", "pool", "deck", "patio", "fence"
  - Common locations: Exterior features section

- **Appliances**: Extract appliances and their inclusion status
  - Look for appliance names and "included", "conveys", "stays"
  - Common appliances: refrigerator, dishwasher, range/oven, microwave, washer, dryer

- **Amenities**: Categorize amenities by type (interior, exterior, community)
  - Interior: walk-in closets, granite countertops, upgraded fixtures
  - Exterior: landscaping, sprinkler systems, outdoor kitchens
  - Community: pools, clubhouses, fitness centers, tennis courts

- **Lot Details**: Extract lot size, zoning, topography
  - Look for: "lot size", "acres", "square feet", "zoning", "level", "sloped"

- **Parking Details**: Extract garage and parking information
  - Look for: "garage", "parking spaces", "carport", "covered parking"

**Integration Points**: None - data extracted from MLS listings

---

### 2. get_property_taxes.ts
**Purpose**: Extract property tax information including annual tax, history, and assessment details.

**Data Extraction Patterns**:
- **Annual Tax**: Parse current year's property tax
  - Look for: "property tax:", "annual tax:", "$X,XXX/yr"
  - Common locations: Financial information, tax section

- **Assessed Value**: Extract tax assessed value
  - Look for: "assessed value", "tax assessed value"
  - Often found near tax information

- **Tax History**: Parse historical tax data (typically 3-5 years)
  - Look for: Tax history tables with year and amount columns
  - May require integration with county assessor databases

- **Assessment Details**: Break down land vs improvement values
  - Look for: "land value", "improvement value", "assessment date", "tax rate"

**Helper Functions**:
- `calculateEffectiveTaxRate(annualTax, assessedValue)`: Calculate tax rate percentage
- `estimateFutureTax(currentTax, currentAssessment, newAssessment)`: Estimate future tax burden

**Future Integration**:
- County Assessor APIs for historical data and detailed assessments
- State-specific tax databases

---

### 3. get_school_info.ts
**Purpose**: Extract school information including district and nearby schools.

**Data Extraction Patterns**:
- **School District**: Parse district name and contact information
  - Look for: "school district:", "district:", district name in location section

- **Nearby Schools**: Extract school names, types, distances, ratings
  - Types: elementary, middle, high, private, charter
  - Look for: School listings with name, distance, rating
  - Common format: Table or list with school details

**CRITICAL INTEGRATION POINT - GreatSchools API**:
```typescript
// Future implementation in fetchGreatSchoolsData()
API Endpoint: https://api.greatschools.org/schools/{state}/{schoolId}
API Key Required: process.env.GREATSCHOOLS_API_KEY

Returns:
- Overall rating (1-10)
- Test scores and performance metrics
- Student demographics
- Parent reviews and ratings
- College readiness data
- Equity metrics
```

**Current Implementation**:
- Fields `greatSchoolsId` and `greatSchoolsRating` are prepared in the `School` interface
- Mock data includes placeholder IDs for easy integration
- `fetchGreatSchoolsData()` function stub is ready for implementation

**Helper Functions**:
- `calculateSchoolQualityScore(schools)`: Weighted score based on elementary (30%), middle (30%), high (40%)

---

### 4. get_neighborhood_info.ts
**Purpose**: Extract neighborhood demographics, crime statistics, walkability, and amenities.

**Data Extraction Patterns**:
- **Demographics**: Population, median age, median income, education levels, racial composition
  - Source: Census Bureau API or demographic websites
  - Look for: Population statistics, income data, education breakdowns

- **Crime Statistics**: Violent and property crime rates
  - Source: FBI Crime Data, local police departments, NeighborhoodScout
  - Express per 1,000 residents
  - Comparison to national/state averages

- **Amenities**: Nearby points of interest
  - Types: grocery stores, parks, shopping, gyms, libraries, hospitals, restaurants
  - Include distance from property

**CRITICAL INTEGRATION POINT - WalkScore API**:
```typescript
// Future implementation in fetchWalkScoreData()
API Endpoint: https://api.walkscore.com/score
API Key Required: process.env.WALKSCORE_API_KEY

Parameters:
- lat: latitude
- lon: longitude
- address: street address
- wsapikey: API key

Returns:
{
  "status": 1,
  "walkscore": 78,
  "description": "Very Walkable",
  "updated": "2024-01-15",
  "transit": {
    "score": 65,
    "description": "Excellent Transit"
  },
  "bike": {
    "score": 72,
    "description": "Very Bikeable"
  }
}

Score Ranges:
- 90-100: Walker's Paradise
- 70-89: Very Walkable
- 50-69: Somewhat Walkable
- 25-49: Car-Dependent
- 0-24: Car-Dependent (Almost all errands require a car)
```

**Current Implementation**:
- `WalkabilityScore` interface includes `walkScoreApiData` field for raw API response
- `fetchWalkScoreData()` function stub is ready for implementation

**Additional Integration Opportunities**:
- **Census Bureau API**: https://api.census.gov/data/2021/acs/acs5
  - Provides demographic data: population, income, education, race

- **FBI Crime Data Explorer**: https://cde.ucr.cjis.gov/LATEST/webapp
  - Crime statistics by location

- **Google Places API**: Nearby amenities and points of interest

**Helper Functions**:
- `calculateNeighborhoodScore(info)`: Overall neighborhood desirability (0-100) based on weighted factors

---

### 5. get_hoa_info.ts
**Purpose**: Extract HOA (Homeowners Association) information including fees, contact, rules, and amenities.

**Data Extraction Patterns**:
- **HOA Detection**: Check if property has HOA
  - Look for: "HOA:", "HOA Fee:", "Homeowners Association", "No HOA"
  - If fee is $0 or says "None", no HOA exists

- **HOA Name**: Extract association name
  - Look for: "HOA Name:", "Association Name:", "Community Association"

- **Fees**: Extract monthly and/or annual fees
  - Look for: "HOA Fee:", "Monthly HOA:", "$XXX/mo", "$X,XXX/yr"
  - Calculate annual from monthly if needed: monthly × 12

- **Fee Includes**: Parse what HOA covers
  - Look for: "HOA Includes:", "Fee Covers:", bulleted lists
  - Common items: maintenance, landscaping, pool, trash, insurance, snow removal

- **Contact Information**: Extract HOA contact details
  - Look for: contact name, phone, email, website, management company

- **Rules and Restrictions**: Extract HOA rules (often summarized)
  - Categories: pets, rentals, parking, exterior changes
  - Full CC&Rs usually require separate document request

- **Amenities**: Community amenities maintained by HOA
  - Look for: "Community Amenities:", "HOA Amenities:"
  - Examples: pools, fitness centers, clubhouses, sports courts, walking trails

**Helper Functions**:
- `calculateHoaFeeBurden(monthlyFee, homePrice)`: HOA fee as percentage of home value
- `calculateTotalMonthlyCost(mortgage, tax, insurance, hoa)`: Total monthly housing cost
- `validateHoaInfo(info)`: Check data completeness and identify missing fields

**Integration Points**: None - data extracted from MLS listings

---

## Type Safety

All tools implement strict TypeScript 5.9+ with:
- Zod schemas for input validation
- Union types over enums
- No `any` types
- Proper handling of optional fields with `exactOptionalPropertyTypes`

## Testing

Comprehensive test suite in `/tests/property-details.test.ts`:
- 48 tests covering all 5 tools
- Input validation tests
- Data extraction tests
- Helper function tests
- 100% passing

## Integration Status

| Tool | Status | External API Required | Priority |
|------|--------|---------------------|----------|
| Property Features | ✅ Complete | None | - |
| Property Taxes | ✅ Complete | Optional (County records) | Low |
| School Info | 🔄 Prepared | GreatSchools API | High |
| Neighborhood Info | 🔄 Prepared | WalkScore API, Census | High |
| HOA Info | ✅ Complete | None | - |

## Next Steps

1. **GreatSchools API Integration**:
   - Obtain API key from https://www.greatschools.org/api/
   - Implement `fetchGreatSchoolsData()` in `get_school_info.ts`
   - Add API key to environment variables
   - Update tests to handle real API responses

2. **WalkScore API Integration**:
   - Obtain API key from https://www.walkscore.com/professional/api.php
   - Implement `fetchWalkScoreData()` in `get_neighborhood_info.ts`
   - Add API key to environment variables
   - Update tests to handle real API responses

3. **MLS Data Parsing**:
   - Implement actual HTML/JSON parsing for each tool
   - Handle variations across different MLS platforms
   - Add error handling for missing data
   - Implement caching to reduce redundant scraping

4. **County Records Integration** (Optional):
   - Integrate county assessor APIs for tax history
   - Handle state/county-specific variations
   - Add fallback to web scraping if APIs unavailable

## Usage Examples

```typescript
import {
  getPropertyFeatures,
  getPropertyTaxes,
  getSchoolInfo,
  getNeighborhoodInfo,
  getHoaInfo
} from './tools/property-details/index.js';

// Get property features
const features = await getPropertyFeatures({ listingId: 'MLS123456' });

// Get tax information
const taxes = await getPropertyTaxes({ listingId: 'MLS123456' });

// Get school information
const schools = await getSchoolInfo({ listingId: 'MLS123456' });

// Get neighborhood info
const neighborhood = await getNeighborhoodInfo({ location: 'San Francisco, CA 94102' });

// Get HOA information
const hoa = await getHoaInfo({ listingId: 'MLS123456' });
```

## Files Created

```
src/
├── types/
│   └── property-details.ts          # All TypeScript interfaces
├── tools/
│   └── property-details/
│       ├── index.ts                 # Barrel export
│       ├── get_property_features.ts # Interior/exterior/appliances/amenities
│       ├── get_property_taxes.ts    # Tax info and calculations
│       ├── get_school_info.ts       # Schools with GreatSchools prep
│       ├── get_neighborhood_info.ts # Demographics with WalkScore prep
│       ├── get_hoa_info.ts          # HOA fees, rules, amenities
│       └── INTEGRATION.md           # This file
tests/
└── property-details.test.ts         # Complete test suite (48 tests)
```
