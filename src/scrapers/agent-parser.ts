/**
 * Agent Profile Parser
 * Extracts agent data from IDX broker platforms
 */

import type { Page } from 'playwright';
import type {
  AgentProfile,
  AgentSearchResult,
  AgentLicense,
  AgentContact,
  AgentSpecialization,
  AgentListing,
  SalesTransaction,
  ListingStatus
} from '../tools/agent-broker/types.js';
import { ParseError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

/**
 * Type guard for specialization validation
 */
function isValidSpecialization(spec: string): spec is AgentSpecialization {
  const validSpecs: readonly AgentSpecialization[] = [
    'buyer', 'seller', 'luxury', 'commercial', 'investment',
    'rental', 'new_construction', 'relocation', 'foreclosure'
  ];
  return validSpecs.includes(spec as AgentSpecialization);
}

/**
 * Type guard for listing status validation
 */
function isValidListingStatus(status: string): status is ListingStatus {
  const validStatuses: readonly ListingStatus[] = [
    'active', 'pending', 'sold', 'off_market', 'coming_soon'
  ];
  return validStatuses.includes(status as ListingStatus);
}

/**
 * Type guard for license status validation
 */
function isValidLicenseStatus(status: string): status is 'active' | 'inactive' | 'expired' {
  return status === 'active' || status === 'inactive' || status === 'expired';
}

export class AgentParser {
  /**
   * Parse agent search results from IDX agent directory
   */
  async parseAgentSearchResults(page: Page): Promise<readonly AgentSearchResult[]> {
    try {
      await page.waitForSelector('.agent-card, .agentCard, [data-agent-id]', {
        timeout: 10000
      });

      const agents = await page.$$eval(
        '.agent-card, .agentCard, [data-agent-id]',
        (elements) => {
          return elements.map((el) => {
            const agentId = el.getAttribute('data-agent-id')
              ?? el.getAttribute('data-id')
              ?? '';

            const name = el.querySelector('.agent-name, .agentName, h3, h4')
              ?.textContent?.trim() ?? '';

            const brokerage = el.querySelector('.agent-brokerage, .brokerage-name, .company')
              ?.textContent?.trim() ?? '';

            const ratingText = el.querySelector('.agent-rating, .rating, [data-rating]')
              ?.textContent?.trim() ?? '0';

            const reviewCountText = el.querySelector('.review-count, .reviews')
              ?.textContent?.trim() ?? '0';

            const specializationsText = el.querySelector('.agent-specializations, .specializations')
              ?.textContent?.trim() ?? '';

            const location = el.querySelector('.agent-location, .location')
              ?.textContent?.trim() ?? '';

            const phone = el.querySelector('.agent-phone, .phone, [href^="tel:"]')
              ?.textContent?.trim() ?? '';

            return {
              agentId,
              name,
              brokerageName: brokerage,
              rating: ratingText,
              reviewCount: reviewCountText,
              specializations: specializationsText,
              location,
              phone
            };
          }).filter(agent => agent.agentId && agent.name);
        }
      );

      const parsedAgents = agents
        .map((rawAgent): AgentSearchResult | null => {
          const rating = Number.parseFloat(rawAgent.rating);
          const reviewCount = Number.parseInt(rawAgent.reviewCount.replace(/\D/g, ''), 10);

          if (Number.isNaN(rating) || rating < 0 || rating > 5) {
            return null;
          }

          const specs = rawAgent.specializations
            .split(/[,;]/)
            .map(s => s.trim().toLowerCase().replace(/\s+/g, '_'))
            .filter(isValidSpecialization);

          return {
            agentId: rawAgent.agentId,
            name: rawAgent.name,
            brokerageName: rawAgent.brokerageName,
            rating,
            reviewCount: Number.isNaN(reviewCount) ? 0 : reviewCount,
            specializations: specs,
            location: rawAgent.location,
            phone: rawAgent.phone
          };
        })
        .filter((agent): agent is AgentSearchResult => agent !== null);

      logger.info('Parsed agent search results', { count: parsedAgents.length });
      return parsedAgents;
    } catch (error) {
      throw new ParseError(
        'Failed to parse agent search results',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  /**
   * Parse detailed agent profile from agent detail page
   */
  async parseAgentProfile(page: Page, agentId: string): Promise<AgentProfile> {
    try {
      await page.waitForSelector('.agent-profile, .agent-details, [data-agent-profile]', {
        timeout: 10000
      });

      const rawData = await page.evaluate(() => {
        const getText = (selector: string): string => {
          return document.querySelector(selector)?.textContent?.trim() ?? '';
        };

        const getNumber = (selector: string): number => {
          const text = getText(selector).replace(/[^0-9.]/g, '');
          return Number.parseFloat(text) || 0;
        };

        return {
          name: getText('.agent-name, .agentName, h1'),
          brokerageName: getText('.agent-brokerage, .brokerage-name, .company'),
          rating: getText('.agent-rating, .rating, [data-rating]'),
          reviewCount: getText('.review-count, .reviews'),
          yearsExperience: getText('.years-experience, .experience'),
          specializations: getText('.agent-specializations, .specializations'),
          bio: getText('.agent-bio, .bio, .description'),
          languages: getText('.agent-languages, .languages'),
          serviceAreas: getText('.service-areas, .areas-served'),
          email: getText('.agent-email, [href^="mailto:"]'),
          phone: getText('.agent-phone, [href^="tel:"]'),
          website: document.querySelector<HTMLAnchorElement>('.agent-website, [rel="website"]')?.href ?? '',
          address: getText('.agent-address, .office-address'),
          licenses: Array.from(
            document.querySelectorAll('.license-item, [data-license]')
          ).map((el) => ({
            number: el.querySelector('.license-number')?.textContent?.trim() ?? '',
            state: el.querySelector('.license-state')?.textContent?.trim() ?? '',
            expiration: el.querySelector('.license-expiration')?.textContent?.trim() ?? '',
            status: el.querySelector('.license-status')?.textContent?.trim() ?? ''
          }))
        };
      });

      const contact = this.parseContactData({
        email: rawData.email,
        phone: rawData.phone,
        website: rawData.website,
        address: rawData.address
      });

      if (!contact) {
        throw new ParseError('Invalid agent contact information', { agentId });
      }

      const licenses = rawData.licenses
        .map((licData): AgentLicense | null => {
          const status = licData.status.toLowerCase().trim();
          if (!isValidLicenseStatus(status)) {
            return null;
          }

          return {
            licenseNumber: licData.number,
            state: licData.state,
            expirationDate: licData.expiration,
            status
          };
        })
        .filter((lic): lic is AgentLicense => lic !== null);

      const rating = Number.parseFloat(rawData.rating);
      const reviewCount = Number.parseInt(rawData.reviewCount.replace(/\D/g, ''), 10);
      const yearsExperience = Number.parseInt(rawData.yearsExperience.replace(/\D/g, ''), 10);

      const specializations = rawData.specializations
        .split(/[,;]/)
        .map(s => s.trim().toLowerCase().replace(/\s+/g, '_'))
        .filter(isValidSpecialization);

      const languages = rawData.languages
        .split(/[,;]/)
        .map(l => l.trim())
        .filter(l => l.length > 0);

      const serviceAreas = rawData.serviceAreas
        .split(/[,;]/)
        .map(a => a.trim())
        .filter(a => a.length > 0);

      const profile: AgentProfile = {
        agentId,
        name: rawData.name,
        brokerageName: rawData.brokerageName,
        specializations,
        rating: Number.isNaN(rating) ? 0 : rating,
        reviewCount: Number.isNaN(reviewCount) ? 0 : reviewCount,
        yearsExperience: Number.isNaN(yearsExperience) ? 0 : yearsExperience,
        contact,
        licenses,
        ...(rawData.bio ? { bio: rawData.bio } : {}),
        languages,
        serviceAreas
      };

      logger.info('Parsed agent profile', { agentId, name: rawData.name });
      return profile;
    } catch (error) {
      throw new ParseError(
        'Failed to parse agent profile',
        { error: error instanceof Error ? error.message : String(error), agentId }
      );
    }
  }

  /**
   * Parse agent listings from agent profile or listings page
   */
  async parseAgentListings(page: Page, agentId: string): Promise<readonly AgentListing[]> {
    try {
      await page.waitForSelector('.listing-card, .property-card, [data-listing-id]', {
        timeout: 10000
      });

      const listings = await page.$$eval(
        '.listing-card, .property-card, [data-listing-id]',
        (elements) => {
          return elements.map((el) => {
            const listingId = el.getAttribute('data-listing-id')
              ?? el.getAttribute('data-mls')
              ?? '';

            const address = el.querySelector('.listing-address, .address')
              ?.textContent?.trim() ?? '';

            const price = el.querySelector('.listing-price, .price')
              ?.textContent?.trim() ?? '0';

            const status = el.querySelector('.listing-status, .status')
              ?.textContent?.trim() ?? '';

            const bedrooms = el.querySelector('.beds, .bedrooms, [data-beds]')
              ?.textContent?.trim() ?? '0';

            const bathrooms = el.querySelector('.baths, .bathrooms, [data-baths]')
              ?.textContent?.trim() ?? '0';

            const sqft = el.querySelector('.sqft, .square-feet, [data-sqft]')
              ?.textContent?.trim() ?? '0';

            const listedDate = el.querySelector('.listed-date, .date-listed')
              ?.textContent?.trim() ?? '';

            return {
              listingId,
              address,
              price,
              status,
              bedrooms,
              bathrooms,
              sqft,
              listedDate
            };
          }).filter(listing => listing.listingId && listing.address);
        }
      );

      const parsedListings = listings
        .map((rawListing): AgentListing | null => {
          const price = Number.parseFloat(rawListing.price.replace(/[^0-9.]/g, ''));
          const bedrooms = Number.parseInt(rawListing.bedrooms.replace(/\D/g, ''), 10);
          const bathrooms = Number.parseFloat(rawListing.bathrooms.replace(/[^0-9.]/g, ''));
          const squareFeet = Number.parseInt(rawListing.sqft.replace(/\D/g, ''), 10);

          if (Number.isNaN(price) || Number.isNaN(bedrooms) ||
              Number.isNaN(bathrooms) || Number.isNaN(squareFeet)) {
            return null;
          }

          const status = rawListing.status.toLowerCase().trim().replace(/\s+/g, '_');
          if (!isValidListingStatus(status)) {
            return null;
          }

          return {
            listingId: rawListing.listingId,
            address: rawListing.address,
            price,
            status,
            bedrooms,
            bathrooms,
            squareFeet,
            listedDate: rawListing.listedDate || new Date().toISOString()
          };
        })
        .filter((listing): listing is AgentListing => listing !== null);

      logger.info('Parsed agent listings', { agentId, count: parsedListings.length });
      return parsedListings;
    } catch (error) {
      throw new ParseError(
        'Failed to parse agent listings',
        { error: error instanceof Error ? error.message : String(error), agentId }
      );
    }
  }

  /**
   * Parse agent sales history from profile or transactions page
   */
  async parseAgentSalesHistory(page: Page, agentId: string): Promise<readonly SalesTransaction[]> {
    try {
      await page.waitForSelector('.sale-card, .transaction, [data-transaction-id]', {
        timeout: 10000
      });

      const transactions = await page.$$eval(
        '.sale-card, .transaction, [data-transaction-id]',
        (elements) => {
          return elements.map((el) => {
            const transactionId = el.getAttribute('data-transaction-id')
              ?? el.getAttribute('data-sale-id')
              ?? '';

            const address = el.querySelector('.sale-address, .property-address')
              ?.textContent?.trim() ?? '';

            const salePrice = el.querySelector('.sale-price, .sold-price')
              ?.textContent?.trim() ?? '0';

            const saleDate = el.querySelector('.sale-date, .sold-date')
              ?.textContent?.trim() ?? '';

            const propertyType = el.querySelector('.property-type, .type')
              ?.textContent?.trim() ?? '';

            const daysOnMarket = el.querySelector('.days-on-market, .dom')
              ?.textContent?.trim() ?? '0';

            return {
              transactionId,
              address,
              salePrice,
              saleDate,
              propertyType,
              daysOnMarket
            };
          }).filter(tx => tx.transactionId && tx.address);
        }
      );

      const parsedTransactions = transactions
        .map((rawTx): SalesTransaction | null => {
          const salePrice = Number.parseFloat(rawTx.salePrice.replace(/[^0-9.]/g, ''));
          const daysOnMarket = Number.parseInt(rawTx.daysOnMarket.replace(/\D/g, ''), 10);

          if (Number.isNaN(salePrice) || Number.isNaN(daysOnMarket)) {
            return null;
          }

          return {
            transactionId: rawTx.transactionId,
            address: rawTx.address,
            salePrice,
            saleDate: rawTx.saleDate,
            propertyType: rawTx.propertyType,
            daysOnMarket
          };
        })
        .filter((tx): tx is SalesTransaction => tx !== null);

      logger.info('Parsed agent sales history', { agentId, count: parsedTransactions.length });
      return parsedTransactions;
    } catch (error) {
      throw new ParseError(
        'Failed to parse agent sales history',
        { error: error instanceof Error ? error.message : String(error), agentId }
      );
    }
  }

  /**
   * Parse and validate contact data
   */
  private parseContactData(data: {
    email: string;
    phone: string;
    website?: string;
    address?: string;
  }): AgentContact | null {
    if (!data.email || !data.phone) {
      return null;
    }

    if (!data.email.includes('@')) {
      return null;
    }

    return {
      email: data.email,
      phone: data.phone,
      ...(data.website !== undefined ? { website: data.website } : {}),
      ...(data.address !== undefined ? { address: data.address } : {})
    };
  }
}
