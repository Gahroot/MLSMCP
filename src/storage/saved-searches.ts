/**
 * JSON-based persistence for saved searches
 * Strict TypeScript with zero tolerance for type safety violations
 */

import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import type { SavedSearch, SavedSearchStorage } from '../types/index.js';

const STORAGE_DIR = join(process.cwd(), 'data');
const STORAGE_FILE = join(STORAGE_DIR, 'saved-searches.json');

/**
 * Initialize storage file if it doesn't exist
 */
async function initStorage(): Promise<void> {
  try {
    await fs.access(STORAGE_FILE);
  } catch {
    await fs.mkdir(STORAGE_DIR, { recursive: true });
    const initialData: SavedSearchStorage = {
      searches: [],
      version: '1.0.0'
    };
    await fs.writeFile(STORAGE_FILE, JSON.stringify(initialData, null, 2));
  }
}

/**
 * Read all saved searches from storage
 */
export async function readSavedSearches(): Promise<SavedSearch[]> {
  await initStorage();
  const data = await fs.readFile(STORAGE_FILE, 'utf-8');
  const storage: SavedSearchStorage = JSON.parse(data) as SavedSearchStorage;
  return storage.searches;
}

/**
 * Write saved searches to storage
 */
export async function writeSavedSearches(searches: SavedSearch[]): Promise<void> {
  await initStorage();
  const storage: SavedSearchStorage = {
    searches,
    version: '1.0.0'
  };
  await fs.writeFile(STORAGE_FILE, JSON.stringify(storage, null, 2));
}

/**
 * Add a new saved search
 */
export async function addSavedSearch(search: SavedSearch): Promise<void> {
  const searches = await readSavedSearches();
  searches.push(search);
  await writeSavedSearches(searches);
}

/**
 * Delete a saved search by ID
 */
export async function deleteSavedSearch(id: string): Promise<boolean> {
  const searches = await readSavedSearches();
  const filtered = searches.filter(s => s.id !== id);

  if (filtered.length === searches.length) {
    return false; // ID not found
  }

  await writeSavedSearches(filtered);
  return true;
}

/**
 * Get a saved search by ID
 */
export async function getSavedSearchById(id: string): Promise<SavedSearch | undefined> {
  const searches = await readSavedSearches();
  return searches.find(s => s.id === id);
}

/**
 * Update last checked timestamp for a saved search
 */
export async function updateLastChecked(id: string, timestamp: string): Promise<boolean> {
  const searches = await readSavedSearches();
  const search = searches.find(s => s.id === id);

  if (!search) {
    return false;
  }

  search.lastChecked = timestamp;
  await writeSavedSearches(searches);
  return true;
}
