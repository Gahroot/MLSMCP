/**
 * Map & Location Tools
 * Export all geospatial search and analysis tools
 */

export {
  searchByPolygon,
  SearchByPolygonInputSchema,
  type SearchByPolygonInput,
  type SearchByPolygonOutput,
} from './search_by_polygon.js';

export {
  searchByRadius,
  SearchByRadiusInputSchema,
  type SearchByRadiusInput,
  type SearchByRadiusOutput,
} from './search_by_radius.js';

export {
  getNearbyAmenities,
  GetNearbyAmenitiesInputSchema,
  isSchoolAmenity,
  isGenericAmenity,
  type GetNearbyAmenitiesInput,
  type GetNearbyAmenitiesOutput,
  type AmenityType,
  type SchoolAmenity,
  type GenericAmenity,
  type AmenityResult,
} from './get_nearby_amenities.js';

export {
  getCommuteTimes,
  GetCommuteTimesInputSchema,
  createDestination,
  validateDestinations,
  categorizeCommuteTime,
  getCommuteStatistics,
  DestinationSchema,
  type GetCommuteTimesInput,
  type GetCommuteTimesOutput,
  type Destination,
  type CommuteResult,
} from './get_commute_times.js';
