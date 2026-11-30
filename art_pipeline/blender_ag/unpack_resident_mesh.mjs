// Blender's glTF importer does not read EXT_meshopt_compression. Reuse the
// game's own decoder, preserving original attributes, indices and texture.
import fs from 'node:fs';
import { MeshoptDecoder } from '../../node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';

const [source, dest] = process.argv.slice(2);
const bytes = fs.readFileSync(source);
const jsonSize = bytes.readUInt32LE(12);
const doc = JSON.parse(bytes.subarray(20, 20 + jsonSize));
const data = bytes.subarray(28 + jsonSize);
await MeshoptDecoder.ready;
const chunks = [];
let size = 0;
for (const view of doc.bufferViews) {
  const ext = view.extensions?.EXT_meshopt_compression;
  let chunk;
  if (ext) {
    chunk = Buffer.alloc(view.byteLength);
    MeshoptDecoder.decodeGltfBuffer(chunk, ext.count, ext.byteStride,
      data.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), ext.mode, ext.filter);
    delete view.extensions.EXT_meshopt_compression;
    if (!Object.keys(view.extensions).length) delete view.extensions;
  } else {
    chunk = data.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
  }
  view.byteOffset = size;
  view.buffer = 0;
  chunks.push(chunk);
  const pad = (4 - chunk.length % 4) % 4;
  chunks.push(Buffer.alloc(pad));
  size += chunk.length + pad;
}
doc.buffers = [{ byteLength: size }];
for (const key of ['extensionsRequired', 'extensionsUsed']) {
  if (doc[key]) doc[key] = doc[key].filter(x => x !== 'EXT_meshopt_compression');
}
const json = Buffer.from(JSON.stringify(doc));
const header = Buffer.alloc(20);
const jsonPad = Buffer.alloc((4 - json.length % 4) % 4, 32);
const binaryHeader = Buffer.alloc(8);
header.write('glTF'); header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + json.length + jsonPad.length + size, 8);
header.writeUInt32LE(json.length + jsonPad.length, 12); header.write('JSON', 16);
binaryHeader.writeUInt32LE(size); binaryHeader.write('BIN\0', 4);
fs.writeFileSync(dest, Buffer.concat([header, json, jsonPad, binaryHeader, ...chunks]));
