// Reading a zip: the entries Dreda's "Move to Dredda" writes are stored
// (method 0), read here with no help. A file someone opened and zipped
// again may be deflated (method 8): those are handed to `inflate`, which in
// the browser is DecompressionStream('deflate-raw'). Entries are found
// through the central directory, so sizes written after the data (flag
// bit 3) are read correctly too.
//
// Pure apart from the inflate it is given.

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

export type Inflate = (raw: Uint8Array) => Promise<Uint8Array>;

export class ZipReadError extends Error {}

/** DecompressionStream('deflate-raw'), where the platform has it. */
export async function inflateRaw(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new ZipReadError('This browser cannot open a compressed zip.');
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function readZip(bytes: Uint8Array, inflate: Inflate = inflateRaw): Promise<ZipEntry[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end of central directory record: 22 bytes, plus a comment of up to 65 535.
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipReadError('This is not a zip file.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new ZipReadError('The zip file is damaged.');
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = dec.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith('/')) continue;
    if (local + 30 > bytes.length || view.getUint32(local, true) !== 0x04034b50) throw new ZipReadError('The zip file is damaged.');
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    if (raw.length !== size) throw new ZipReadError('The zip file is cut short.');
    if (method === 0) out.push({ name, bytes: raw.slice() });
    else if (method === 8) out.push({ name, bytes: await inflate(raw) });
    else throw new ZipReadError(`"${name}" is packed in a way Dredda cannot read.`);
  }
  return out;
}
