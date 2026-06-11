import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.join(__dirname, '../data/db.json');

/**
 * Reads the database state.
 * @returns {Object} - Parsed DB object.
 */
export function readDB() {
  try {
    const data = fs.readFileSync(dbPath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading database file:', error);
    return { services: [], inquiries: [], crmDeals: [] };
  }
}

/**
 * Writes the database state.
 * @param {Object} data - The database state to write.
 */
export function writeDB(data) {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
  } catch (error) {
    console.error('Error writing database file:', error);
  }
}

/**
 * Gets the services catalog.
 * @returns {Array}
 */
export function getServices() {
  return readDB().services;
}

/**
 * Gets all inquiries.
 * @returns {Array}
 */
export function getInquiries() {
  return readDB().inquiries;
}

/**
 * Gets a specific inquiry by ID.
 * @param {string} id
 * @returns {Object|null}
 */
export function getInquiryById(id) {
  const db = readDB();
  return db.inquiries.find(inq => inq.id === id) || null;
}

/**
 * Updates an inquiry by ID.
 * @param {string} id
 * @param {Object} updates
 * @returns {Object|null}
 */
export function updateInquiry(id, updates) {
  const db = readDB();
  const index = db.inquiries.findIndex(inq => inq.id === id);
  if (index === -1) return null;

  const current = db.inquiries[index];
  const updated = {
    ...current,
    ...updates,
    auditLog: [
      ...(current.auditLog || []),
      ...(updates.auditLog || [])
    ]
  };

  // Dedup audit logs if any (or just overwrite/append)
  db.inquiries[index] = updated;
  writeDB(db);
  return updated;
}

/**
 * Syncs a deal to the CRM.
 * @param {Object} deal
 */
export function syncToCRM(deal) {
  const db = readDB();
  db.crmDeals = db.crmDeals || [];
  db.crmDeals.push({
    ...deal,
    syncedAt: new Date().toISOString()
  });
  writeDB(db);
}
