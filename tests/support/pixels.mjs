// Reads the pixels of a PNG from the browser, with Node's zlib. Only the 8-bit color types.
import { inflateSync } from 'node:zlib';

const CHANNELS = { 2: 3, 6: 4 };

/** { width, height, data } with 4 bytes a pixel: red, green, blue, alpha. */
export function decodePng(buffer) {
  let width;
  let height;
  let channels;
  const parts = [];
  for (let at = 8; at < buffer.length;) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = CHANNELS[body[9]];
      if (body[8] !== 8 || !channels) throw new Error('Only 8-bit RGB and RGBA are read.');
    } else if (type === 'IDAT') parts.push(body);
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const row = width * channels;
  const lines = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const byte = raw[y * (row + 1) + 1 + x];
      const left = x >= channels ? lines[y * row + x - channels] : 0;
      const up = y ? lines[(y - 1) * row + x] : 0;
      const corner = x >= channels && y ? lines[(y - 1) * row + x - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - corner;
        const [a, b, c] = [left, up, corner].map((value) => Math.abs(estimate - value));
        predicted = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      lines[y * row + x] = (byte + predicted) & 255;
    }
  }
  const data = Buffer.alloc(width * height * 4, 255);
  for (let pixel = 0; pixel < width * height; pixel++) {
    for (let channel = 0; channel < channels; channel++) {
      data[pixel * 4 + channel] = lines[pixel * channels + channel];
    }
  }
  return { width, height, data };
}

/** The share of pixels that differ clearly between two pictures of the same size. */
export function changedShare(first, second) {
  let changed = 0;
  for (let at = 0; at < first.data.length; at += 4) {
    const gap =
      Math.abs(first.data[at] - second.data[at]) +
      Math.abs(first.data[at + 1] - second.data[at + 1]) +
      Math.abs(first.data[at + 2] - second.data[at + 2]);
    if (gap > 40) changed++;
  }
  return changed / (first.width * first.height);
}

/**
 * What a picture of the map holds: the share of pixels that differ from the corner's color and the
 * share that are strongly colored, which are the towers.
 */
export function describePicture({ width, height, data }) {
  let different = 0;
  let colored = 0;
  const background = data.subarray(0, 3);
  for (let at = 0; at < data.length; at += 4) {
    const [red, green, blue] = [data[at], data[at + 1], data[at + 2]];
    const gap =
      Math.abs(red - background[0]) +
      Math.abs(green - background[1]) +
      Math.abs(blue - background[2]);
    if (gap > 30) different++;
    if (Math.max(red, green, blue) - Math.min(red, green, blue) > 90) colored++;
  }
  const pixels = width * height;
  return { different: different / pixels, colored: colored / pixels };
}
