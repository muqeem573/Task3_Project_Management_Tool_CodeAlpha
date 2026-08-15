/**
 * jsonDb.js
 * ---------------------------------------------------------------------------
 * Lightweight, dependency-free JSON file "database" utility.
 *
 * Why not a real DB (MongoDB/Postgres)?
 * This project is meant to run instantly in VS Code with zero external
 * services (no DB server to install/configure). Each "collection" is a JSON
 * array persisted to disk under backend/src/data/*.json. Writes are queued
 * per-collection to avoid race conditions on concurrent requests.
 *
 * For production use, swap this module for a real driver (mongoose, prisma,
 * sequelize, etc.) -- the rest of the codebase only depends on the small
 * CRUD API exposed below, so the swap is isolated to this one file.
 * ---------------------------------------------------------------------------
 */
const fs = require('fs');
const path = require('path');

// Allows tests to redirect all reads/writes to a throwaway temp directory
// (see backend/tests/*.test.js) instead of the real dev data files.
const DATA_DIR = process.env.DATA_DIR_OVERRIDE || path.join(__dirname, '..', 'data');
const writeQueues = {};

function filePath(collection) {
  return path.join(DATA_DIR, `${collection}.json`);
}

function ensureFile(collection) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const fp = filePath(collection);
  if (!fs.existsSync(fp)) fs.writeFileSync(fp, '[]', 'utf-8');
  return fp;
}

function readAll(collection) {
  const fp = ensureFile(collection);
  try {
    const raw = fs.readFileSync(fp, 'utf-8');
    return raw.trim() ? JSON.parse(raw) : [];
  } catch (err) {
    console.error(`[jsonDb] Failed to parse ${collection}.json:`, err.message);
    return [];
  }
}

function writeAll(collection, records) {
  const fp = ensureFile(collection);
  const tmp = `${fp}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf-8');
  fs.renameSync(tmp, fp); // atomic swap avoids partial/corrupt writes
}

function nextId(records) {
  return records.reduce((max, r) => (r.id > max ? r.id : max), 0) + 1;
}

/** Serialize mutations to the same collection to prevent lost updates. */
function enqueue(collection, task) {
  const prev = writeQueues[collection] || Promise.resolve();
  const next = prev.then(task, task);
  writeQueues[collection] = next.catch(() => {});
  return next;
}

module.exports = {
  findAll(collection, predicate) {
    const all = readAll(collection);
    return predicate ? all.filter(predicate) : all;
  },
  findOne(collection, predicate) {
    return readAll(collection).find(predicate) || null;
  },
  findById(collection, id) {
    return readAll(collection).find((r) => r.id === Number(id)) || null;
  },
  insert(collection, record) {
    return enqueue(collection, () => {
      const all = readAll(collection);
      const withId = { id: nextId(all), createdAt: new Date().toISOString(), ...record };
      all.push(withId);
      writeAll(collection, all);
      return withId;
    });
  },
  update(collection, id, patch) {
    return enqueue(collection, () => {
      const all = readAll(collection);
      const idx = all.findIndex((r) => r.id === Number(id));
      if (idx === -1) return null;
      all[idx] = { ...all[idx], ...patch, updatedAt: new Date().toISOString() };
      writeAll(collection, all);
      return all[idx];
    });
  },
  remove(collection, id) {
    return enqueue(collection, () => {
      const all = readAll(collection);
      const idx = all.findIndex((r) => r.id === Number(id));
      if (idx === -1) return false;
      all.splice(idx, 1);
      writeAll(collection, all);
      return true;
    });
  },
  seedIfEmpty(collection, seedRecords) {
    const all = readAll(collection);
    if (all.length === 0) {
      const withIds = seedRecords.map((record, idx) => ({
        id: idx + 1,
        createdAt: new Date().toISOString(),
        ...record,
      }));
      writeAll(collection, withIds);
      return withIds;
    }
    return all;
  },
};
