/**
 * Showcase IDX Platform Parser
 * Extracts listing data from Showcase IDX platform websites
 */

import type { Page } from 'playwright';
import type { ListingData, PropertyStatus, PropertyType, Photo, OpenHouse, PriceHistory } from '../types/listing.js';
import { ParseError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { randomDelay } from '../utils/anti-bot.js';

export class ShowcaseIdxParser {
  /**
   * Parse listing search results from Showcase IDX search page
   */
  async parseSearchResults(page: Page): Promise<Array<{ url: string; id: string }>> {
    try {
      await page.waitForSelector('.sh-results-card, .listing-card, .property-card', { timeout: 10000 });

      const listings = await page.$$eval(
        '.sh-results-card, .listing-card, .property-card',
        (elements) => {
          return elements.map((el) => {
            const link = el.querySelector<HTMLAnchorElement>('a[href*="/listing/"], a.card-link');
            const idElement = el.querySelector('[data-listing-id], [data-mls]');

            return {
              url: link?.href ?? '',
              id: idElement?.getAttribute('data-listing-id') ?? idElement?.getAttribute('data-mls') ?? ''
            };
          }).filter(item => item.url && item.id);
        }
      );

      logger.info('Parsed Showcase IDX search results', { count: listings.length });
      return listings;
    } catch (error) {
      throw new ParseError(
        'Failed to parse Showcase IDX search results',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  /**
   * Parse full listing details from Showcase IDX detail page
   */
  async parseListingDetails(page: Page, sourceUrl: string): Promise<ListingData> {
    try {
      await page.waitForSelector('.sh-listing-container, .listing-details, .property-detail-container', { timeout: 10000 });

      const rawData = await page.evaluate(() => {
        const getText = (selector: string): string => {
          return document.querySelector(selector)?.textContent?.trim() ?? '';
        };

        const getNumber = (selector: string): number => {
          const text = getText(selector).replace(/[^0-9.]/g, '');
          return parseFloat(text) || 0;
        };

        const price = getNumber('.sh-price, .listing-price, [data-price]');
        const beds = getNumber('.sh-beds, .bed-count, [data-beds]');
        const baths = getNumber('.sh-baths, .bath-count, [data-baths]');
        const sqft = getNumber('.sh-sqft, .square-feet, [data-sqft]');

        const addressFull = getText('.sh-address, .listing-address, .property-address');
        const addressParts = addressFull.split(',').map(s => s.trim());

        const address = addressParts[0] || '';
        const city = addressParts[1] || '';
        const stateZip = addressParts[2] || '';
        const stateZipParts = stateZip.split(' ');
        const state = stateZipParts[0] || '';
        const zipCode = stateZipParts[1] || '';

        const statusText = getText('.sh-status, .listing-status, .property-status');
        const typeText = getText('.sh-type, .listing-type, .property-type');

        const description = getText('.sh-description, .listing-description, .property-remarks');
        const mlsNumber = getText('.sh-mls, .mls-number, [data-mls-number]');

        const daysOnMarket = getNumber('.sh-dom, .days-on-market');
        const yearBuilt = getNumber('.sh-year-built, .year-built');
        const lotSize = getNumber('.sh-lot-size, .lot-size-value');

        const photos = Array.from(
          document.querySelectorAll<HTMLImageElement>('.sh-photo img, .listing-photo img, .property-image img')
        ).map((img, index) => ({
          url: img.src || img.dataset.src || img.dataset.lazy || '',
          caption: img.alt || undefined,
          order: index,
          isMain: index === 0
        })).filter(photo => photo.url);

        const virtualTourLink = document.querySelector<HTMLAnchorElement>('.sh-virtual-tour, .virtual-tour-link');
        const virtualTourUrl = virtualTourLink?.href ?? undefined;

        const agentName = getText('.sh-agent-name, .agent-name');
        const agentPhone = getText('.sh-agent-phone, .agent-phone');
        const agentEmail = getText('.sh-agent-email, .agent-email');
        const agentCompany = getText('.sh-office-name, .agent-office, .brokerage');

        const propertyTax = getNumber('.sh-tax, .property-tax');
        const hoaFee = getNumber('.sh-hoa, .hoa-fee');

        return {
          price,
          beds,
          baths,
          sqft: sqft || undefined,
          address,
          city,
          state,
          zipCode,
          statusText,
          typeText,
          description: description || undefined,
          mlsNumber: mlsNumber || undefined,
          daysOnMarket: daysOnMarket || undefined,
          yearBuilt: yearBuilt || undefined,
          lotSize: lotSize || undefined,
          photos,
          virtualTourUrl,
          agentName,
          agentPhone,
          agentEmail,
          agentCompany,
          propertyTax: propertyTax || undefined,
          hoaFee: hoaFee || undefined
        };
      });

      const status = this.normalizeStatus(rawData.statusText);
      const propertyType = this.normalizePropertyType(rawData.typeText);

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
          county: ''
        },
        details: rawData.yearBuilt || rawData.lotSize ? {
          yearBuilt: rawData.yearBuilt,
          lotSize: rawData.lotSize,
          lotSizeUnit: rawData.lotSize ? 'sqft' as const : undefined
        } : undefined,
        financial: rawData.propertyTax || rawData.hoaFee ? {
          propertyTax: rawData.propertyTax,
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
          sourceBroker: 'Showcase IDX',
          scrapedAt: new Date().toISOString(),
          mlsNumber: rawData.mlsNumber ?? undefined
        }
      } as ListingData;

      logger.info('Parsed Showcase IDX listing details', { mlsNumber: rawData.mlsNumber });
      return listing;
    } catch (error) {
      throw new ParseError(
        'Failed to parse Showcase IDX listing details',
        { error: error instanceof Error ? error.message : String(error), sourceUrl }
      );
    }
  }

  /**
   * Normalize status text to PropertyStatus enum
   */
  private normalizeStatus(statusText: string): PropertyStatus {
    const normalized = statusText.toLowerCase().trim();

    if (normalized.includes('active')) return 'Active';
    if (normalized.includes('pending')) return 'Pending';
    if (normalized.includes('sold')) return 'Sold';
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

    if (normalized.includes('single') || normalized.includes('sfr') || normalized.includes('residential')) return 'Single Family';
    if (normalized.includes('condo')) return 'Condo';
    if (normalized.includes('townhouse') || normalized.includes('townhome')) return 'Townhouse';
    if (normalized.includes('multi')) return 'Multi-Family';
    if (normalized.includes('land') || normalized.includes('lot')) return 'Land';
    if (normalized.includes('commercial')) return 'Commercial';
    if (normalized.includes('mobile') || normalized.includes('manufactured')) return 'Mobile/Manufactured';
    if (normalized.includes('apartment')) return 'Apartment';

    return 'Single Family';
  }

  /**
   * Parse listing photos from Showcase IDX detail page
   */
  async parseListingPhotos(page: Page): Promise<Photo[]> {
    try {
      await randomDelay(200, 500);

      const rawPhotos = await page.$$eval(
        '.sh-photo img, .listing-photo img, .property-image img, .gallery-item img, [data-gallery] img',
        (images) => {
          return images.map((img, index) => {
            const imgElement = img as HTMLImageElement;
            const src = imgElement.getAttribute('src') ?? imgElement.getAttribute('data-src') ?? imgElement.getAttribute('data-lazy') ?? '';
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

      const photos: Photo[] = rawPhotos.map(raw => {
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

      logger.info('Parsed Showcase IDX photos', { count: photos.length });
      return photos;
    } catch (error) {
      logger.error('Failed to parse Showcase IDX photos', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Parse open house information from Showcase IDX detail page
   */
  async parseOpenHouses(page: Page): Promise<OpenHouse[]> {
    try {
      await randomDelay(200, 500);

      const openHouses = await page.$$eval(
        '.sh-open-house, .open-house, .openhouse-item, [data-open-house]',
        (elements) => {
          return elements.map((el) => {
            const dateEl = el.querySelector('.oh-date, .openhouse-date, [data-date]');
            const timeEl = el.querySelector('.oh-time, .openhouse-time, [data-time]');
            const descEl = el.querySelector('.oh-description, .openhouse-desc');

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

      logger.info('Parsed Showcase IDX open houses', { count: parsedOpenHouses.length });
      return parsedOpenHouses;
    } catch (error) {
      logger.error('Failed to parse Showcase IDX open houses', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Parse price history from Showcase IDX detail page
   */
  async parsePriceHistory(page: Page): Promise<PriceHistory[]> {
    try {
      await randomDelay(200, 500);

      const historyEntries = await page.$$eval(
        '.sh-price-history tr, .price-history-row, .history-item, [data-price-history] tr',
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

      logger.info('Parsed Showcase IDX price history', { count: priceHistory.length });
      return priceHistory;
    } catch (error) {
      logger.error('Failed to parse Showcase IDX price history', { error: error instanceof Error ? error.message : String(error) });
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
