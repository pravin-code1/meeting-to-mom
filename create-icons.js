const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Minimal PNG generator without external dependencies
function createPNG(width, height, pixelShader) {
  // PNG signature
  const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

  // IHDR chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData.writeUInt8(8, 8); // 8-bit depth
  ihdrData.writeUInt8(6, 9); // RGBA color
  ihdrData.writeUInt8(0, 10); // compression
  ihdrData.writeUInt8(0, 11); // filter
  ihdrData.writeUInt8(0, 12); // interlace
  const ihdrChunk = createChunk('IHDR', ihdrData);

  // Raw image data: scanline filter byte (0) + RGBA pixels
  const rawBytes = Buffer.alloc(height * (1 + width * 4));
  let offset = 0;
  for (let y = 0; y < height; y++) {
    rawBytes.writeUInt8(0, offset++); // Filter byte for scanline
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelShader(x, y, width, height);
      rawBytes.writeUInt8(r, offset++);
      rawBytes.writeUInt8(g, offset++);
      rawBytes.writeUInt8(b, offset++);
      rawBytes.writeUInt8(a, offset++);
    }
  }

  // IDAT chunk (compressed raw data)
  const compressed = zlib.deflateSync(rawBytes);
  const idatChunk = createChunk('IDAT', compressed);

  // IEND chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuf = Buffer.from(type, 'ascii');
  const crcBody = Buffer.concat([typeBuf, data]);

  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBody), 0);

  return Buffer.concat([length, typeBuf, data, crc]);
}

// Standard CRC-32 implementation
function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (-(crc & 1) & 0xEDB88320);
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Generate color.png (192x192) - Microsoft Teams violet icon
const colorPng = createPNG(192, 192, (x, y, w, h) => {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
  
  // Rounded squircle background (#5B5FC7)
  const cornerRadius = 36;
  const inBox = x >= 12 && x <= w - 12 && y >= 12 && y <= h - 12;
  
  if (!inBox) return [0, 0, 0, 0];
  
  // Draw an M / microphone symbol in white
  const isLetterM = (
    (x >= 64 && x <= 78 && y >= 64 && y <= 128) ||
    (x >= 114 && x <= 128 && y >= 64 && y <= 128) ||
    (x >= 78 && x <= 96 && Math.abs((y - 64) - (x - 78) * 1.5) < 10 && y <= 104) ||
    (x >= 96 && x <= 114 && Math.abs((y - 64) - (114 - x) * 1.5) < 10 && y <= 104)
  );

  if (isLetterM) {
    return [255, 255, 255, 255]; // White
  }
  return [0x5B, 0x5F, 0xC7, 255]; // Teams Purple #5B5FC7
});

// Generate outline.png (32x32) - monochrome white/transparent outline icon
const outlinePng = createPNG(32, 32, (x, y, w, h) => {
  const isOutlineM = (
    (x >= 8 && x <= 11 && y >= 8 && y <= 24) ||
    (x >= 20 && x <= 23 && y >= 8 && y <= 24) ||
    (x >= 11 && x <= 16 && Math.abs((y - 8) - (x - 11) * 1.6) < 2.5 && y <= 18) ||
    (x >= 16 && x <= 20 && Math.abs((y - 8) - (20 - x) * 1.6) < 2.5 && y <= 18)
  );
  if (isOutlineM) {
    return [255, 255, 255, 255];
  }
  return [0, 0, 0, 0];
});

const teamsDir = path.join(__dirname, 'teams');
if (!fs.existsSync(teamsDir)) fs.mkdirSync(teamsDir, { recursive: true });

fs.writeFileSync(path.join(teamsDir, 'color.png'), colorPng);
fs.writeFileSync(path.join(teamsDir, 'outline.png'), outlinePng);

console.log('✅ Generated teams/color.png (192x192) and teams/outline.png (32x32)');
