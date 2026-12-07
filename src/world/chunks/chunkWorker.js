/**
 * Web Worker Wrapper for YOIsland (YourOwnIsland) v4.0-alpha Procedural Chunks.
 *
 * Executes `generateChunk()` off the main thread and returns transferable
 * `Float32Array` heightField buffers (zero-copy structured transfer).
 * Safe to import in Node.js environments (guards `self` listener registration).
 */

import { generateChunk } from './chunkGenerator.js';

/**
 * Pure message handler shared by the Web Worker runtime and unit tests.
 * Returns `{ response, transferables }`.
 */
export function handleChunkWorkerRequest(payload) {
  if (!payload || typeof payload !== 'object') {
    return {
      response: { type: 'error', requestId: null, message: 'Invalid worker payload' },
      transferables: [],
    };
  }

  const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

  if (payload.type === 'generate') {
    const { requestId, worldSeed, cx, cz, options } = payload;
    const chunk = generateChunk(worldSeed, cx, cz, options);
    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const transferables = chunk.heightField?.buffer ? [chunk.heightField.buffer] : [];
    return {
      response: {
        type: 'generated',
        requestId,
        chunk,
        durationMs: t1 - t0,
      },
      transferables,
    };
  }

  if (payload.type === 'generateBatch' && Array.isArray(payload.coords)) {
    const { requestId, worldSeed, coords, options } = payload;
    const chunks = [];
    const transferables = [];
    for (const coord of coords) {
      const chunk = generateChunk(worldSeed, coord.cx, coord.cz, options);
      chunks.push(chunk);
      if (chunk.heightField?.buffer) {
        transferables.push(chunk.heightField.buffer);
      }
    }
    const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    return {
      response: {
        type: 'generatedBatch',
        requestId,
        chunks,
        durationMs: t1 - t0,
      },
      transferables,
    };
  }

  return {
    response: {
      type: 'error',
      requestId: payload.requestId ?? null,
      message: `Unknown worker message type: ${String(payload.type)}`,
    },
    transferables: [],
  };
}

// Register Web Worker listener only when running inside an actual DedicatedWorkerGlobalScope
const isDedicatedWorker =
  typeof self !== 'undefined' &&
  typeof self.postMessage === 'function' &&
  typeof window === 'undefined';

if (isDedicatedWorker) {
  self.addEventListener('message', (event) => {
    try {
      const { response, transferables } = handleChunkWorkerRequest(event.data);
      self.postMessage(response, transferables);
    } catch (err) {
      self.postMessage({
        type: 'error',
        requestId: event?.data?.requestId ?? null,
        cx: event?.data?.cx,
        cz: event?.data?.cz,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  });
}
