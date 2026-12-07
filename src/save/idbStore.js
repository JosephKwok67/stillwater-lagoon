/**
 * IndexedDB Persistence Layer for YOIsland (YourOwnIsland) v4.0-alpha.
 *
 * Object Stores:
 *   - `meta`       (keyPath: 'key')      — world metadata, dual-slot safe writes, daily backups
 *   - `chunkDiffs` (keyPath: 'chunkKey') — sparse per-chunk edits & harvested resource regrowDays
 *   - `ships`      (keyPath: 'id')       — modular ship builds & active fleet entries
 *   - `blueprints` (keyPath: 'id')       — contraption & ship blueprints
 *
 * Features:
 *   - Dual-slot atomic-style metadata writes (`slot_a` / `slot_b`) with FNV-1a checksum
 *     verification and automatic fallback recovery if the active slot is corrupted.
 *   - Full JSON export / import with tamper checksum verification.
 *   - Automatic in-memory fallback when `globalThis.indexedDB` is unavailable (so Node.js
 *     unit tests run identically with full structured-clone semantics).
 */

export const DEFAULT_DB_NAME = 'yoi_stillwater_v4';
export const DB_SCHEMA_VERSION = 1;

export const STORE_NAMES = Object.freeze(['meta', 'chunkDiffs', 'ships', 'blueprints']);

const STORE_KEY_PATHS = Object.freeze({
  meta: 'key',
  chunkDiffs: 'chunkKey',
  ships: 'id',
  blueprints: 'id',
});

export const EXPORT_FORMAT_ID = 'YOISLAND_IDB_EXPORT_V1';

/**
 * Deterministic 32-bit FNV-1a hex checksum (consistent with src/core/saveCodec.js).
 */
export function computeChecksumHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function cloneRecord(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

function assertValidStore(storeName) {
  if (!STORE_KEY_PATHS[storeName]) {
    throw new Error(`[IdbStore] Unknown object store: "${String(storeName)}"`);
  }
}

function isChunkDiffEmpty(diff) {
  if (!diff || typeof diff !== 'object') return true;
  const harvestedCount = diff.harvestedNodes ? Object.keys(diff.harvestedNodes).length : 0;
  const buildCount = diff.buildCells ? Object.keys(diff.buildCells).length : 0;
  const terraformCount = diff.terraforming ? Object.keys(diff.terraforming).length : 0;
  const extraCount = diff.custom ? Object.keys(diff.custom).length : 0;
  return harvestedCount === 0 && buildCount === 0 && terraformCount === 0 && extraCount === 0;
}

/**
 * In-memory Map-backed storage engine mimicking IndexedDB async transactions & structuredClone.
 */
class MemoryBackend {
  constructor() {
    this.kind = 'memory';
    this._stores = new Map();
    for (const name of STORE_NAMES) {
      this._stores.set(name, new Map());
    }
  }

  async open() {
    return this;
  }

  async put(storeName, record) {
    assertValidStore(storeName);
    const kp = STORE_KEY_PATHS[storeName];
    const key = record?.[kp];
    if (key === undefined || key === null) {
      throw new Error(`[IdbStore] Missing keyPath "${kp}" for store "${storeName}"`);
    }
    this._stores.get(storeName).set(String(key), cloneRecord(record));
    return key;
  }

  async get(storeName, key) {
    assertValidStore(storeName);
    const found = this._stores.get(storeName).get(String(key));
    return found === undefined ? null : cloneRecord(found);
  }

  async delete(storeName, key) {
    assertValidStore(storeName);
    this._stores.get(storeName).delete(String(key));
  }

  async getAll(storeName) {
    assertValidStore(storeName);
    const out = [];
    for (const val of this._stores.get(storeName).values()) {
      out.push(cloneRecord(val));
    }
    return out;
  }

  async clear(storeName) {
    assertValidStore(storeName);
    this._stores.get(storeName).clear();
  }

  close() {
    // No-op for memory backend
  }
}

/**
 * Native browser IndexedDB backend.
 */
class IndexedDbBackend {
  constructor(dbName, version) {
    this.kind = 'indexeddb';
    this.dbName = dbName;
    this.version = version;
    this._db = null;
    this._openPromise = null;
  }

  async open() {
    if (this._db) return this._db;
    if (this._openPromise) return this._openPromise;

    this._openPromise = new Promise((resolve, reject) => {
      const req = globalThis.indexedDB.open(this.dbName, this.version);

      req.onupgradeneeded = () => {
        const db = req.result;
        for (const storeName of STORE_NAMES) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: STORE_KEY_PATHS[storeName] });
          }
        }
      };

      req.onsuccess = () => {
        this._db = req.result;
        this._db.onversionchange = () => {
          this._db?.close();
          this._db = null;
        };
        resolve(this._db);
      };

      req.onerror = () => {
        this._openPromise = null;
        reject(req.error || new Error('[IdbStore] Failed to open IndexedDB'));
      };
    });

    return this._openPromise;
  }

  async _tx(storeName, mode, op) {
    assertValidStore(storeName);
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let reqResult;
      try {
        const req = op(store);
        req.onsuccess = () => {
          reqResult = req.result;
        };
        req.onerror = () => {
          reject(req.error || new Error(`[IdbStore] Transaction error on "${storeName}"`));
        };
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(reqResult);
      tx.onerror = () => reject(tx.error || new Error(`[IdbStore] Commit failed on "${storeName}"`));
      tx.onabort = () => reject(tx.error || new Error(`[IdbStore] Transaction aborted on "${storeName}"`));
    });
  }

  async put(storeName, record) {
    return this._tx(storeName, 'readwrite', (store) => store.put(record));
  }

  async get(storeName, key) {
    const res = await this._tx(storeName, 'readonly', (store) => store.get(key));
    return res === undefined ? null : res;
  }

  async delete(storeName, key) {
    await this._tx(storeName, 'readwrite', (store) => store.delete(key));
  }

  async getAll(storeName) {
    const res = await this._tx(storeName, 'readonly', (store) => store.getAll());
    return Array.isArray(res) ? res : [];
  }

  async clear(storeName) {
    await this._tx(storeName, 'readwrite', (store) => store.clear());
  }

  close() {
    if (this._db) {
      this._db.close();
      this._db = null;
      this._openPromise = null;
    }
  }
}

export class IdbStore {
  /**
   * @param {object} [options]
   * @param {string} [options.dbName='yoi_stillwater_v4']
   * @param {number} [options.version=1]
   * @param {boolean} [options.forceMemory=false]
   */
  constructor({ dbName = DEFAULT_DB_NAME, version = DB_SCHEMA_VERSION, forceMemory = false } = {}) {
    this.dbName = dbName;
    this.version = version;
    const hasNativeIdb =
      !forceMemory &&
      typeof globalThis !== 'undefined' &&
      typeof globalThis.indexedDB !== 'undefined' &&
      globalThis.indexedDB !== null &&
      typeof globalThis.indexedDB.open === 'function';

    this._backend = hasNativeIdb ? new IndexedDbBackend(dbName, version) : new MemoryBackend();
    this.backend = this._backend.kind;
  }

  async open() {
    await this._backend.open();
    return this;
  }

  // ---------------------------------------------------------------------------
  // Low-level Store CRUD
  // ---------------------------------------------------------------------------

  async put(storeName, record) {
    return this._backend.put(storeName, record);
  }

  async get(storeName, key) {
    return this._backend.get(storeName, key);
  }

  async delete(storeName, key) {
    return this._backend.delete(storeName, key);
  }

  async getAll(storeName) {
    return this._backend.getAll(storeName);
  }

  async clear(storeName) {
    return this._backend.clear(storeName);
  }

  async clearAll() {
    await Promise.all(STORE_NAMES.map((s) => this._backend.clear(s)));
  }

  close() {
    this._backend.close();
  }

  // ---------------------------------------------------------------------------
  // Dual-Slot Safe Metadata Persistence (`meta` store)
  // ---------------------------------------------------------------------------

  /**
   * Writes metadata safely using dual-slot rotation (`a` <-> `b`) with FNV-1a checksum.
   * Pointer is updated ONLY after the target slot record has been committed.
   */
  async saveMetaSlot(data, { slotGroup = 'world_meta', dailyBackupDay = null } = {}) {
    const pointerKey = `${slotGroup}:pointer`;
    const prevPointer = await this.get('meta', pointerKey);
    const currentSlot = prevPointer?.activeSlot === 'a' ? 'a' : prevPointer?.activeSlot === 'b' ? 'b' : null;
    const nextSlot = currentSlot === 'a' ? 'b' : 'a';
    const nextRevision = (Number(prevPointer?.revision) || 0) + 1;

    const payloadJson = JSON.stringify(data);
    const checksum = computeChecksumHex(payloadJson);
    const slotKey = `${slotGroup}:slot_${nextSlot}`;
    const savedAt = Date.now();

    await this.put('meta', {
      key: slotKey,
      slotGroup,
      slot: nextSlot,
      revision: nextRevision,
      savedAt,
      checksum,
      data,
    });

    await this.put('meta', {
      key: pointerKey,
      slotGroup,
      activeSlot: nextSlot,
      backupSlot: currentSlot,
      revision: nextRevision,
      updatedAt: savedAt,
    });

    if (Number.isFinite(Number(dailyBackupDay))) {
      await this.put('meta', {
        key: `${slotGroup}:daily_${Math.trunc(Number(dailyBackupDay))}`,
        slotGroup,
        day: Math.trunc(Number(dailyBackupDay)),
        savedAt,
        checksum,
        data,
      });
    }

    return {
      ok: true,
      slot: nextSlot,
      revision: nextRevision,
      checksum,
      savedAt,
    };
  }

  /**
   * Loads metadata from the active dual-slot with checksum verification.
   * Automatically falls back to the alternate healthy slot if the active slot is missing or corrupted.
   */
  async loadMetaSlot({ slotGroup = 'world_meta' } = {}) {
    const pointerKey = `${slotGroup}:pointer`;
    const pointer = await this.get('meta', pointerKey);

    const verifySlot = async (slotId) => {
      if (!slotId) return null;
      const rec = await this.get('meta', `${slotGroup}:slot_${slotId}`);
      if (!rec || rec.data === undefined) return null;
      const actualHash = computeChecksumHex(JSON.stringify(rec.data));
      if (actualHash !== rec.checksum) return null;
      return rec;
    };

    const primarySlot = pointer?.activeSlot || 'a';
    const secondarySlot = primarySlot === 'a' ? 'b' : 'a';

    const primary = await verifySlot(primarySlot);
    if (primary) {
      return {
        ok: true,
        slot: primary.slot,
        revision: primary.revision,
        savedAt: primary.savedAt,
        recoveredFromBackup: false,
        data: primary.data,
      };
    }

    const backup = await verifySlot(secondarySlot);
    if (backup) {
      return {
        ok: true,
        slot: backup.slot,
        revision: backup.revision,
        savedAt: backup.savedAt,
        recoveredFromBackup: true,
        data: backup.data,
      };
    }

    return {
      ok: false,
      slot: null,
      revision: 0,
      savedAt: 0,
      recoveredFromBackup: false,
      data: null,
    };
  }

  async setMetaValue(key, value) {
    return this.put('meta', { key: String(key), value, updatedAt: Date.now() });
  }

  async getMetaValue(key, defaultValue = null) {
    const rec = await this.get('meta', String(key));
    return rec && 'value' in rec ? rec.value : defaultValue;
  }

  // ---------------------------------------------------------------------------
  // Chunk Diff Store (`chunkDiffs`)
  // ---------------------------------------------------------------------------

  /**
   * Saves a sparse chunk diff. Automatically deletes the record if the diff is empty
   * (e.g. after harvested nodes regrow) so save size stays minimal.
   */
  async saveChunkDiff(chunkKey, diff, { pruneEmpty = true } = {}) {
    const key = String(chunkKey);
    if (pruneEmpty && isChunkDiffEmpty(diff)) {
      await this.delete('chunkDiffs', key);
      return { pruned: true, chunkKey: key };
    }
    const record = {
      ...diff,
      chunkKey: key,
      updatedAt: Date.now(),
    };
    await this.put('chunkDiffs', record);
    return { pruned: false, chunkKey: key };
  }

  async loadChunkDiff(chunkKey) {
    return this.get('chunkDiffs', String(chunkKey));
  }

  async deleteChunkDiff(chunkKey) {
    return this.delete('chunkDiffs', String(chunkKey));
  }

  async loadAllChunkDiffs() {
    return this.getAll('chunkDiffs');
  }

  async loadChunkDiffMap() {
    const all = await this.getAll('chunkDiffs');
    const map = new Map();
    for (const rec of all) {
      if (rec?.chunkKey) map.set(rec.chunkKey, rec);
    }
    return map;
  }

  // ---------------------------------------------------------------------------
  // Ships & Blueprints Stores (`ships`, `blueprints`)
  // ---------------------------------------------------------------------------

  async saveShip(shipRecord) {
    if (!shipRecord || !shipRecord.id) {
      throw new Error('[IdbStore] Ship record must have an `id`');
    }
    return this.put('ships', { ...shipRecord, updatedAt: Date.now() });
  }

  async loadShip(id) {
    return this.get('ships', String(id));
  }

  async listShips() {
    return this.getAll('ships');
  }

  async deleteShip(id) {
    return this.delete('ships', String(id));
  }

  async saveBlueprint(blueprintRecord) {
    if (!blueprintRecord || !blueprintRecord.id) {
      throw new Error('[IdbStore] Blueprint record must have an `id`');
    }
    return this.put('blueprints', { ...blueprintRecord, updatedAt: Date.now() });
  }

  async loadBlueprint(id) {
    return this.get('blueprints', String(id));
  }

  async listBlueprints() {
    return this.getAll('blueprints');
  }

  async deleteBlueprint(id) {
    return this.delete('blueprints', String(id));
  }

  // ---------------------------------------------------------------------------
  // Full JSON Export / Import Helpers
  // ---------------------------------------------------------------------------

  /**
   * Exports all 4 object stores (`meta`, `chunkDiffs`, `ships`, `blueprints`)
   * to a self-verifying JSON string with FNV-1a integrity checksum.
   */
  async exportAllToJson({ pretty = false } = {}) {
    const stores = {};
    for (const name of STORE_NAMES) {
      stores[name] = await this.getAll(name);
    }
    const storesJson = JSON.stringify(stores);
    const checksum = computeChecksumHex(storesJson);
    const envelope = {
      format: EXPORT_FORMAT_ID,
      schemaVersion: this.version,
      exportedAt: new Date().toISOString(),
      checksum,
      stores,
    };
    return pretty ? JSON.stringify(envelope, null, 2) : JSON.stringify(envelope);
  }

  /**
   * Validates and imports a JSON backup produced by `exportAllToJson()`.
   * Rejects malformed or tampered JSON before mutating existing data.
   */
  async importAllFromJson(rawJson, { clearExisting = true } = {}) {
    if (typeof rawJson !== 'string' || !rawJson.trim()) {
      return { ok: false, error: 'Empty JSON backup input' };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax' };
    }

    if (!parsed || typeof parsed !== 'object' || parsed.format !== EXPORT_FORMAT_ID) {
      return { ok: false, error: `Unsupported backup format (expected ${EXPORT_FORMAT_ID})` };
    }
    if (!parsed.stores || typeof parsed.stores !== 'object') {
      return { ok: false, error: 'Backup payload missing `stores` object' };
    }

    const expectedHash = String(parsed.checksum || '').toLowerCase();
    const actualHash = computeChecksumHex(JSON.stringify(parsed.stores));
    if (!expectedHash || actualHash !== expectedHash) {
      return { ok: false, error: 'Backup integrity checksum mismatch' };
    }

    if (clearExisting) {
      await this.clearAll();
    }

    const counts = {};
    for (const name of STORE_NAMES) {
      const list = Array.isArray(parsed.stores[name]) ? parsed.stores[name] : [];
      let count = 0;
      for (const rec of list) {
        if (rec && typeof rec === 'object') {
          await this.put(name, rec);
          count += 1;
        }
      }
      counts[name] = count;
    }

    return { ok: true, counts };
  }
}

export function createIdbStore(options = {}) {
  return new IdbStore(options);
}

export async function openIdbStore(options = {}) {
  const store = new IdbStore(options);
  await store.open();
  return store;
}

export default IdbStore;
