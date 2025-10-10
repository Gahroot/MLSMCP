/**
 * IDX Broker Platform Parser
 * Extracts listing data from IDX Broker platform websites
 */

import type { Page } from 'playwright';
import type { ListingData, ListingSearchResult, PropertyStatus, PropertyType, Photo, OpenHouse, PriceHistory } from '../types/listing.js';
import { ParseError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { randomDelay } from '../utils/anti-bot.js';
import { DeduplicationTracker } from '../utils/deduplication.js';

export class IdxBrokerParser {
  private deduplicationTracker: DeduplicationTracker;

  constructor() {
    this.deduplicationTracker = new DeduplicationTracker();
  }

  /**
   * Parse listing search results from IDX Broker search page
   */
  async parseSearchResults(page: Page): Promise<ListingSearchResult[]> {
    try {
      await randomDelay(500, 1500);
      await page.waitForSelector('.IDX-resultsCell, .proplist-item, .idx-results-card', { timeout: 10000 });

      const rawListings = await page.$$eval(
        '.IDX-resultsCell, .proplist-item, .idx-results-card',
        (elements) => {
          return elements.map((el) => {
            const link = el.querySelector<HTMLAnchorElement>('a.IDX-resultsLink, a.proplist-link, a[href*="/idx/"]');
            const idElement = el.querySelector('[data-listingid], [data-mls-number], [data-listing-id]');

            const priceEl = el.querySelector('.IDX-price, .proplist-price, .listing-price');
            const priceText = priceEl?.textContent?.trim().replace(/[^0-9]/g, '') ?? '0';

            const bedsEl = el.querySelector('.IDX-beds, .proplist-beds, .beds');
            const bedsText = bedsEl?.textContent?.trim().replace(/[^0-9]/g, '') ?? '0';

            const bathsEl = el.querySelector('.IDX-baths, .proplist-baths, .baths');
            const bathsText = bathsEl?.textContent?.trim().replace(/[^0-9.]/g, '') ?? '0';

            const sqftEl = el.querySelector('.IDX-sqft, .proplist-sqft, .sqft');
            const sqftText = sqftEl?.textContent?.trim().replace(/[^0-9]/g, '') ?? '0';

            const addressEl = el.querySelector('.IDX-address, .proplist-address, .listing-address');
            const addressFull = addressEl?.textContent?.trim() ?? '';
            const addressParts = addressFull.split(',').map(s => s.trim());

            const statusEl = el.querySelector('.IDX-status, .proplist-status, .listing-status');
            const statusText = statusEl?.textContent?.trim() ?? 'Active';

            const typeEl = el.querySelector('.IDX-propertyType, .proplist-type, .property-type');
            const typeText = typeEl?.textContent?.trim() ?? 'Single Family';

            const photoEl = el.querySelector<HTMLImageElement>('img.IDX-photo, img.proplist-photo, img.listing-photo');
            const photoUrl = photoEl?.src ?? photoEl?.dataset.src ?? '';

            const domEl = el.querySelector('.IDX-daysOnMarket, .days-on-market');
            const domText = domEl?.textContent?.trim().replace(/[^0-9]/g, '') ?? '0';

            return {
              url: link?.href ?? '',
              id: idElement?.getAttribute('data-listingid') ?? idElement?.getAttribute('data-mls-number') ?? idElement?.getAttribute('data-listing-id') ?? '',
              price: parseFloat(priceText) || 0,
              beds: parseFloat(bedsText) || 0,
              baths: parseFloat(bathsText) || 0,
              sqft: parseFloat(sqftText) || undefined,
              address: addressParts[0] ?? '',
              city: addressParts[1] ?? '',
              state: addressParts[2]?.split(' ')[0] ?? '',
              zipCode: addressParts[2]?.split(' ')[1] ?? '',
              statusText,
              typeText,
              mainPhotoUrl: photoUrl || undefined,
              daysOnMarket: parseFloat(domText) || undefined
            };
          }).filter(item => item.url && item.id);
        }
      );

      const listings: ListingSearchResult[] = [];
      for (const raw of rawListings) {
        if (this.deduplicationTracker.hasSeen(raw.id)) {
          logger.debug('Skipping duplicate listing', { id: raw.id });
          continue;
        }

        const listing: ListingSearchResult = {
          listingId: raw.id,
          price: raw.price,
          status: this.normalizeStatus(raw.statusText),
          propertyType: this.normalizePropertyType(raw.typeText),
          beds: raw.beds,
          baths: raw.baths,
          address: raw.address,
          city: raw.city,
          state: raw.state,
          zipCode: raw.zipCode,
          sourceUrl: raw.url
        };

        if (raw.sqft !== undefined) {
          listing.sqft = raw.sqft;
        }
        if (raw.mainPhotoUrl !== undefined) {
          listing.mainPhotoUrl = raw.mainPhotoUrl;
        }
        if (raw.daysOnMarket !== undefined) {
          listing.daysOnMarket = raw.daysOnMarket;
        }

        listings.push(listing);

        this.deduplicationTracker.markAsSeen(raw.id, listing, 'IDX Broker', raw.url);
      }

      logger.info('Parsed IDX Broker search results', { count: listings.length });
      return listings;
    } catch (error) {
      throw new ParseError(
        'Failed to parse IDX Broker search results',
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
  }

  /**
   * Parse full listing details from IDX Broker detail page
   */
  async parseListingDetails(page: Page, sourceUrl: string): Promise<ListingData> {
    try {
      await page.waitForSelector('.IDX-details-container, .property-details', { timeout: 10000 });

      const rawData = await page.evaluate(() => {
        const getText = (selector: string): string => {
          return document.querySelector(selector)?.textContent?.trim() ?? '';
        };

        const getNumber = (selector: string): number => {
          const text = getText(selector).replace(/[^0-9.]/g, '');
          return parseFloat(text) || 0;
        };

        const price = getNumber('.IDX-price, .property-price, [data-price]');
        const beds = getNumber('.IDX-beds, .beds-count, [data-beds]');
        const baths = getNumber('.IDX-baths, .baths-count, [data-baths]');
        const sqft = getNumber('.IDX-sqft, .sqft-value, [data-sqft]');

        const address = getText('.IDX-address-street, .street-address');
        const city = getText('.IDX-address-city, .city');
        const state = getText('.IDX-address-state, .state');
        const zipCode = getText('.IDX-address-zip, .zipcode');

        const statusText = getText('.IDX-status, .property-status');
        const typeText = getText('.IDX-propertyType, .property-type');

        const description = getText('.IDX-description, .property-description');
        const mlsNumber = getText('.IDX-mlsNumber, [data-mls-number]');

        const daysOnMarket = getNumber('.IDX-daysOnMarket, .days-on-market');
        const yearBuilt = getNumber('.IDX-yearBuilt, .year-built');
        const lotSize = getNumber('.IDX-lotSize, .lot-size');

        const photos = Array.from(
          document.querySelectorAll<HTMLImageElement>('.IDX-photo img, .property-photo img, .gallery-image img')
        ).map((img, index) => ({
          url: img.src || img.dataset.src || '',
          caption: img.alt || undefined,
          order: index,
          isMain: index === 0
        })).filter(photo => photo.url);

        const agentName = getText('.IDX-agent-name, .agent-name');
        const agentPhone = getText('.IDX-agent-phone, .agent-phone');
        const agentEmail = getText('.IDX-agent-email, .agent-email');
        const agentCompany = getText('.IDX-agent-company, .agent-company, .brokerage-name');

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
          agentName,
          agentPhone,
          agentEmail,
          agentCompany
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
        description: rawData.description,
        agent: rawData.agentName ? {
          name: rawData.agentName,
          phone: rawData.agentPhone ? rawData.agentPhone : undefined,
          email: rawData.agentEmail ? rawData.agentEmail : undefined,
          company: rawData.agentCompany || 'Unknown'
        } : undefined,
        source: {
          sourceUrl,
          sourceBroker: 'IDX Broker',
          scrapedAt: new Date().toISOString(),
          mlsNumber: rawData.mlsNumber ?? undefined
        }
      } as ListingData;

      logger.info('Parsed IDX Broker listing details', { mlsNumber: rawData.mlsNumber });
      return listing;
    } catch (error) {
      throw new ParseError(
        'Failed to parse IDX Broker listing details',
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

    return 'Active';
  }

  /**
   * Normalize property type text to PropertyType enum
   */
  private normalizePropertyType(typeText: string): PropertyType {
    const normalized = typeText.toLowerCase().trim();

    if (normalized.includes('single') || normalized.includes('sfr')) return 'Single Family';
    if (normalized.includes('condo')) return 'Condo';
    if (normalized.includes('townhouse') || normalized.includes('townhome')) return 'Townhouse';
    if (normalized.includes('multi')) return 'Multi-Family';
    if (normalized.includes('land')) return 'Land';
    if (normalized.includes('commercial')) return 'Commercial';
    if (normalized.includes('mobile') || normalized.includes('manufactured')) return 'Mobile/Manufactured';
    if (normalized.includes('apartment')) return 'Apartment';

    return 'Single Family';
  }

  /**
   * Parse listing photos from IDX Broker detail page
   */
  async parseListingPhotos(page: Page): Promise<Photo[]> {
    try {
      await randomDelay(200, 500);

      const rawPhotos = await page.$$eval(
        '.IDX-photo img, .property-photo img, .gallery-image img, .photo-gallery img, [data-gallery] img',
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

      logger.info('Parsed IDX Broker photos', { count: photos.length });
      return photos;
    } catch (error) {
      logger.error('Failed to parse IDX Broker photos', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Parse open house information from IDX Broker detail page
   */
  async parseOpenHouses(page: Page): Promise<OpenHouse[]> {
    try {
      await randomDelay(200, 500);

      const openHouses = await page.$$eval(
        '.IDX-openHouse, .open-house-item, .openhouse-item, [data-open-house]',
        (elements) => {
          return elements.map((el) => {
            const dateEl = el.querySelector('.openhouse-date, .oh-date, [data-date]');
            const timeEl = el.querySelector('.openhouse-time, .oh-time, [data-time]');
            const descEl = el.querySelector('.openhouse-desc, .oh-desc');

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

      logger.info('Parsed IDX Broker open houses', { count: parsedOpenHouses.length });
      return parsedOpenHouses;
    } catch (error) {
      logger.error('Failed to parse IDX Broker open houses', { error: error instanceof Error ? error.message : String(error) });
      return [];
    }
  }

  /**
   * Parse price history from IDX Broker detail page
   */
  async parsePriceHistory(page: Page): Promise<PriceHistory[]> {
    try {
      await randomDelay(200, 500);

      const historyEntries = await page.$$eval(
        '.IDX-priceHistory tr, .price-history-item, .history-row, [data-price-history] tr',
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

      logger.info('Parsed IDX Broker price history', { count: priceHistory.length });
      return priceHistory;
    } catch (error) {
      logger.error('Failed to parse IDX Broker price history', { error: error instanceof Error ? error.message : String(error) });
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
