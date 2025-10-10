/**
 * Diverse Solutions Platform Parser
 * Extracts listing data from Diverse Solutions IDX platform websites
 */

import type { Page } from 'playwright';
import type { ListingData, PropertyStatus, PropertyType, Photo, OpenHouse, PriceHistory } from '../types/listing.js';
import { ParseError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export class DiverseSolutionsParser {
  /**
   * Parse listing search results from Diverse Solutions search page
   */
  async parseSearchResults(page: Page): Promise<Array<{ url: string; id: string }>> {
    try {
      await page.waitForSelector('.ds-listing, .dsidx-listing, .property-listing', { timeout: 10000 });

      const listings = await page.$$eval(
        '.ds-listing, .dsidx-listing, .property-listing',
        (elements) => {
          return elements.map((el) => {
            const link = el.querySelector<HTMLAnchorElement>('a.ds-link, a.listing-link, a[href*="/idx/"]');
            const idElement = el.querySelector('[data-id], [data-listing-id]');

            return {
              url: link?.href ?? '',
              id: idElement?.getAttribute('data-id') ?? idElement?.getAttribute('data-listing-id') ?? ''
            };
          }).filter(item => item.url && item.id);
        }
      );

      logger.info('Parsed Diverse Solutions search results', { count: listings.length });
      return listings;
    } catch (error) {
      throw new ParseError(
        'Failed to parse Diverse Solutions search results',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  /**
   * Parse full listing details from Diverse Solutions detail page
   */
  async parseListingDetails(page: Page, sourceUrl: string): Promise<ListingData> {
    try {
      await page.waitForSelector('.ds-details, .dsidx-details, .listing-detail', { timeout: 10000 });

      const rawData = await page.evaluate(() => {
        const getText = (selector: string): string => {
          return document.querySelector(selector)?.textContent?.trim() ?? '';
        };

        const getNumber = (selector: string): number => {
          const text = getText(selector).replace(/[^0-9.]/g, '');
          return parseFloat(text) || 0;
        };

        const price = getNumber('.ds-price, .dsidx-price, .listing-price');
        const beds = getNumber('.ds-beds, .dsidx-beds, .bedroom-count');
        const baths = getNumber('.ds-baths, .dsidx-baths, .bathroom-count');
        const sqft = getNumber('.ds-sqft, .dsidx-sqft, .square-footage');

        const address = getText('.ds-street, .dsidx-address-street');
        const city = getText('.ds-city, .dsidx-address-city');
        const state = getText('.ds-state, .dsidx-address-state');
        const zipCode = getText('.ds-zip, .dsidx-address-zip');
        const county = getText('.ds-county, .dsidx-county');

        const statusText = getText('.ds-status, .dsidx-status');
        const typeText = getText('.ds-type, .dsidx-property-type');

        const description = getText('.ds-remarks, .dsidx-description, .listing-remarks');
        const mlsNumber = getText('.ds-mls, .dsidx-mls-number');

        const daysOnMarket = getNumber('.ds-dom, .dsidx-days-on-market');
        const yearBuilt = getNumber('.ds-year, .dsidx-year-built');
        const lotSize = getNumber('.ds-lot-size, .dsidx-lot-size');

        const propertyTax = getNumber('.ds-tax, .dsidx-taxes');
        const taxYear = getNumber('.ds-tax-year, .dsidx-tax-year');
        const hoaFee = getNumber('.ds-hoa, .dsidx-hoa-fee');

        const photos = Array.from(
          document.querySelectorAll<HTMLImageElement>('.ds-photo img, .dsidx-photo img, .gallery img')
        ).map((img, index) => ({
          url: img.src || img.dataset.src || img.dataset.original || '',
          caption: img.alt || undefined,
          order: index,
          isMain: index === 0
        })).filter(photo => photo.url);

        const virtualTourLink = document.querySelector<HTMLAnchorElement>('.ds-tour, .virtual-tour');
        const virtualTourUrl = virtualTourLink?.href ?? undefined;

        const agentName = getText('.ds-agent, .dsidx-agent-name');
        const agentPhone = getText('.ds-agent-phone, .dsidx-agent-phone');
        const agentEmail = getText('.ds-agent-email, .dsidx-agent-email');
        const agentCompany = getText('.ds-office, .dsidx-office-name');

        const cooling = getText('.ds-cooling, .dsidx-cooling');
        const heating = getText('.ds-heating, .dsidx-heating');
        const parking = getText('.ds-parking, .dsidx-parking');
        const basement = getText('.ds-basement, .dsidx-basement');

        return {
          price,
          beds,
          baths,
          sqft: sqft || undefined,
          address,
          city,
          state,
          zipCode,
          county,
          statusText,
          typeText,
          description: description || undefined,
          mlsNumber: mlsNumber || undefined,
          daysOnMarket: daysOnMarket || undefined,
          yearBuilt: yearBuilt || undefined,
          lotSize: lotSize || undefined,
          propertyTax: propertyTax || undefined,
          taxYear: taxYear || undefined,
          hoaFee: hoaFee || undefined,
          photos,
          virtualTourUrl,
          agentName,
          agentPhone,
          agentEmail,
          agentCompany,
          cooling,
          heating,
          parking,
          basement
        };
      });

      const status = this.normalizeStatus(rawData.statusText);
      const propertyType = this.normalizePropertyType(rawData.typeText);

      const hasFeatures = rawData.cooling || rawData.heating || rawData.parking || rawData.basement;
      const hasDetails = rawData.yearBuilt || rawData.lotSize || hasFeatures;

      const listing = {
        price: rawData.price,
        status,
        propertyType,
        beds: rawData.beds,
        baths: rawData.baths,
        sqft: rawData.sqft,
        daysOnMarket: rawData.daysOnMarket,
        pricePerSqft: rawData.sqft ? rawData.price / rawData.sqft : undefined,
        location: {
          address: rawData.address,
          city: rawData.city,
          state: rawData.state,
          zipCode: rawData.zipCode,
          county: rawData.county || 'Unknown'
        },
        details: hasDetails ? {
          yearBuilt: rawData.yearBuilt,
          lotSize: rawData.lotSize,
          lotSizeUnit: rawData.lotSize ? 'sqft' as const : undefined,
          features: hasFeatures ? {
            cooling: rawData.cooling ? rawData.cooling : undefined,
            heating: rawData.heating ? rawData.heating : undefined,
            parking: rawData.parking ? rawData.parking : undefined,
            basement: rawData.basement ? rawData.basement : undefined
          } : undefined
        } : undefined,
        financial: rawData.propertyTax || rawData.taxYear || rawData.hoaFee ? {
          propertyTax: rawData.propertyTax,
          taxYear: rawData.taxYear,
          hoaFee: rawData.hoaFee
        } : undefined,
        photos: rawData.photos.map(p => {
          const photo: Photo = {
            url: p.url,
            order: p.order,
            isMain: p.isMain
          };
          if (p.caption) {
            photo.caption = p.caption;
          }
          return photo;
        }),
        virtualTourUrl: rawData.virtualTourUrl,
        description: rawData.description,
        agent: rawData.agentName ? {
          name: rawData.agentName,
          phone: rawData.agentPhone ? rawData.agentPhone : undefined,
          email: rawData.agentEmail ? rawData.agentEmail : undefined,
          company: rawData.agentCompany || 'Unknown'
        } : undefined,
        source: {
          sourceUrl,
          sourceBroker: 'Diverse Solutions',
          scrapedAt: new Date().toISOString(),
          mlsNumber: rawData.mlsNumber ?? undefined
        }
      } as ListingData;

      logger.info('Parsed Diverse Solutions listing details', { mlsNumber: rawData.mlsNumber });
      return listing;
    } catch (error) {
      throw new ParseError(
        'Failed to parse Diverse Solutions listing details',
        { error: error instanceof Error ? error.message : String(error), sourceUrl }
      );
    }
  }

  /**
   * Normalize status text to PropertyStatus enum
   */
  private normalizeStatus(statusText: string): PropertyStatus {
    const normalized = statusText.toLowerCase().trim();

    if (normalized.includes('active') || normalized.includes('for sale')) return 'Active';
    if (normalized.includes('pending') || normalized.includes('under contract')) return 'Pending';
    if (normalized.includes('sold') || normalized.includes('closed')) return 'Sold';
    if (normalized.includes('contingent')) return 'Contingent';
    if (normalized.includes('coming soon')) return 'Coming Soon';
    if (normalized.includes('withdrawn')) return 'Withdrawn';
    if (normalized.includes('expired')) return 'Expired';
    if (normalized.includes('off market')) return 'Off Market';

    return 'Active';
  }

  /**
   * Normalize property type text to PropertyType enum
   */
  private normalizePropertyType(typeText: string): PropertyType {
    const normalized = typeText.toLowerCase().trim();

    if (normalized.includes('single') || normalized.includes('sfr') || normalized.includes('detached')) return 'Single Family';
    if (normalized.includes('condo')) return 'Condo';
    if (normalized.includes('townhouse') || normalized.includes('townhome') || normalized.includes('attached')) return 'Townhouse';
    if (normalized.includes('multi') || normalized.includes('duplex') || normalized.includes('triplex')) return 'Multi-Family';
    if (normalized.includes('land') || normalized.includes('lot') || normalized.includes('vacant')) return 'Land';
    if (normalized.includes('commercial') || normalized.includes('business')) return 'Commercial';
    if (normalized.includes('mobile') || normalized.includes('manufactured')) return 'Mobile/Manufactured';
    if (normalized.includes('apartment')) return 'Apartment';

    return 'Single Family';
  }

  /**
   * Parse listing photos from Diverse Solutions detail page
   */
  async parseListingPhotos(page: Page): Promise<Photo[]> {
    try {
      const photos = await page.$$eval(
        '.ds-photo img, .dsidx-photo img, .gallery img, .photo-gallery img, [data-gallery] img',
        (images) => {
          return images.map((img, index) => {
            const imgElement = img as HTMLImageElement;
            const src = imgElement.getAttribute('src') ?? imgElement.getAttribute('data-src') ?? imgElement.getAttribute('data-original') ?? '';
            const alt = imgElement.getAttribute('alt') ?? undefined;
            const width = imgElement.naturalWidth || undefined;
            const height = imgElement.naturalHeight || undefined;

            return {
              url: src,
              caption: alt,
              order: index,
              width,
              height,
              isMain: index === 0
            };
          }).filter(photo => photo.url && !photo.url.includes('placeholder') && !photo.url.includes('loading'));
        }
      );

      const validPhotos: Photo[] = photos.map(raw => {
        const photo: Photo = {
          url: raw.url,
          order: raw.order,
          isMain: raw.isMain
        };
        if (raw.caption !== undefined) {
          photo.caption = raw.caption;
        }
        if (raw.width !== undefined) {
          photo.width = raw.width;
        }
        if (raw.height !== undefined) {
          photo.height = raw.height;
        }
        return photo;
      });

      logger.info('Parsed Diverse Solutions photos', { count: validPhotos.length });
      return validPhotos;
    } catch (error) {
      logger.error('Failed to parse Diverse Solutions photos', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Parse open house information from Diverse Solutions detail page
   */
  async parseOpenHouses(page: Page): Promise<OpenHouse[]> {
    try {
      const openHouses = await page.$$eval(
        '.ds-open-house, .dsidx-openhouse, .open-house-item, [data-open-house]',
        (elements) => {
          return elements.map((el) => {
            const dateEl = el.querySelector('.oh-date, .openhouse-date, [data-date]');
            const timeEl = el.querySelector('.oh-time, .openhouse-time, [data-time]');
            const descEl = el.querySelector('.oh-desc, .openhouse-description');

            const dateText = dateEl?.textContent?.trim() ?? '';
            const timeText = timeEl?.textContent?.trim() ?? '';
            const description = descEl?.textContent?.trim() ?? undefined;

            const timeParts = timeText.split('-').map(t => t.trim());
            const startTime = timeParts[0] ?? '';
            const endTime = timeParts[1] ?? timeParts[0] ?? '';

            return {
              date: dateText,
              startTime,
              endTime,
              description
            };
          }).filter(oh => oh.date && oh.startTime);
        }
      );

      const parsedOpenHouses: OpenHouse[] = [];
      for (const oh of openHouses) {
        try {
          const dateObj = new Date(oh.date);
          const startTimeStr = `${oh.date} ${oh.startTime}`;
          const endTimeStr = `${oh.date} ${oh.endTime}`;

          const openHouse: OpenHouse = {
            date: dateObj.toISOString().split('T')[0] ?? oh.date,
            startTime: new Date(startTimeStr).toISOString(),
            endTime: new Date(endTimeStr).toISOString()
          };

          if (oh.description !== undefined) {
            openHouse.description = oh.description;
          }

          parsedOpenHouses.push(openHouse);
        } catch {
          logger.debug('Failed to parse open house date', { raw: oh });
        }
      }

      logger.info('Parsed Diverse Solutions open houses', { count: parsedOpenHouses.length });
      return parsedOpenHouses;
    } catch (error) {
      logger.error('Failed to parse Diverse Solutions open houses', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Parse price history from Diverse Solutions detail page
   */
  async parsePriceHistory(page: Page): Promise<PriceHistory[]> {
    try {
      const historyEntries = await page.$$eval(
        '.ds-price-history tr, .dsidx-history tr, .price-history-row, [data-price-history] tr',
        (rows) => {
          return rows.map((row) => {
            const cells = row.querySelectorAll('td, .history-cell');
            if (cells.length < 2) return null;

            const dateEl = cells[0];
            const priceEl = cells[1];
            const eventEl = cells[2];

            const dateText = dateEl?.textContent?.trim() ?? '';
            const priceText = priceEl?.textContent?.trim().replace(/[^0-9]/g, '') ?? '0';
            const eventText = eventEl?.textContent?.trim() ?? 'Price Change';

            return {
              date: dateText,
              price: parseFloat(priceText),
              event: eventText
            };
          }).filter(entry => entry !== null && entry.date && entry.price > 0);
        }
      );

      const priceHistory: PriceHistory[] = [];
      let previousPrice = 0;

      for (const entry of historyEntries) {
        if (!entry) continue;

        try {
          const dateObj = new Date(entry.date);
          const event = this.normalizePriceEvent(entry.event);

          const priceChange = previousPrice > 0 ? entry.price - previousPrice : undefined;
          const priceChangePercent = previousPrice > 0 ? ((entry.price - previousPrice) / previousPrice) * 100 : undefined;

          const historyEntry: PriceHistory = {
            date: dateObj.toISOString().split('T')[0] ?? entry.date,
            price: entry.price,
            event
          };

          if (priceChange !== undefined) {
            historyEntry.priceChange = priceChange;
          }
          if (priceChangePercent !== undefined) {
            historyEntry.priceChangePercent = priceChangePercent;
          }

          priceHistory.push(historyEntry);

          previousPrice = entry.price;
        } catch {
          logger.debug('Failed to parse price history date', { raw: entry });
        }
      }

      logger.info('Parsed Diverse Solutions price history', { count: priceHistory.length });
      return priceHistory;
    } catch (error) {
      logger.error('Failed to parse Diverse Solutions price history', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Normalize price event text
   */
  private normalizePriceEvent(eventText: string): 'Listed' | 'Price Change' | 'Sold' | 'Pending' | 'Withdrawn' | 'Expired' {
    const normalized = eventText.toLowerCase().trim();

    if (normalized.includes('listed') || normalized.includes('list')) return 'Listed';
    if (normalized.includes('sold')) return 'Sold';
    if (normalized.includes('pending')) return 'Pending';
    if (normalized.includes('withdrawn')) return 'Withdrawn';
    if (normalized.includes('expired')) return 'Expired';

    return 'Price Change';
  }
}
