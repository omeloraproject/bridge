import { crc32, deflateRawSync } from "node:zlib";

/** A plain zip file. Big enough for a batch of PDFs, and it saves adding a package for one download. */
export function zip(files: { name: string; data: Buffer }[], at = new Date()): Buffer {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1), date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const parts: Buffer[] = [], index: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8"), packed = deflateRawSync(f.data), small = packed.length < f.data.length, body = small ? packed : f.data;
    // The same fields go before each file and again in the index at the end. 0x0800 says names are UTF-8.
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0); about.writeUInt16LE(0x0800, 2); about.writeUInt16LE(small ? 8 : 0, 4); about.writeUInt16LE(time, 6); about.writeUInt16LE(date, 8);
    about.writeUInt32LE(crc32(f.data), 10); about.writeUInt32LE(body.length, 14); about.writeUInt32LE(f.data.length, 18); about.writeUInt16LE(name.length, 22);
    const head = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), about, name]);
    parts.push(head, body);
    const end = Buffer.alloc(14); end.writeUInt32LE(offset, 10);
    index.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), about, end, name);
    offset += head.length + body.length;
  }
  const list = Buffer.concat(index), last = Buffer.alloc(22);
  last.write("PK\x05\x06", 0, "latin1"); last.writeUInt16LE(files.length, 8); last.writeUInt16LE(files.length, 10); last.writeUInt32LE(list.length, 12); last.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, list, last]);
}
