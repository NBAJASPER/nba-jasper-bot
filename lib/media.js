let sharpCache;
export async function getSharp() {
  if (sharpCache !== undefined) return sharpCache;
  try {
    sharpCache = (await import('sharp')).default;
  } catch {
    sharpCache = null;
  }
  return sharpCache;
}

export const sharpError = '🛠️ Image tools need the `sharp` package. Owner: run `npm install` on the server/panel, restart the bot, and try again.';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function textStickerBuffer(text, { size = 512, bg = '#7c3aed', fg = '#ffffff' } = {}) {
  const sharp = await getSharp();
  if (!sharp) return null;
  const words = esc(text).slice(0, 60);
  const fontSize = words.length > 24 ? 44 : words.length > 12 ? 64 : 88;
  const svg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1026"/><stop offset="0.55" stop-color="${bg}"/><stop offset="1" stop-color="#ec4899"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" rx="64" fill="url(#g)"/>
    <text x="50%" y="52%" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="bold"
      fill="${fg}" text-anchor="middle" dominant-baseline="middle">${words}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 90 }).toBuffer();
}

export async function logoBuffer(text) {
  const sharp = await getSharp();
  if (!sharp) return null;
  const name = esc(text).slice(0, 28);
  const fontSize = name.length > 18 ? 72 : name.length > 10 ? 96 : 128;
  const svg = `<svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#070b1f"/><stop offset="0.5" stop-color="#2b1055"/><stop offset="1" stop-color="#0f2a4a"/>
      </linearGradient>
      <linearGradient id="tx" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#22d3ee"/><stop offset="0.5" stop-color="#a78bfa"/><stop offset="1" stop-color="#f472b6"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <circle cx="640" cy="300" r="150" fill="none" stroke="url(#tx)" stroke-width="10" opacity="0.9"/>
    <text x="50%" y="310" font-family="DejaVu Sans, Arial, sans-serif" font-size="150" font-weight="bold"
      fill="url(#tx)" text-anchor="middle" dominant-baseline="middle">${esc(name.charAt(0).toUpperCase() || 'N')}</text>
    <text x="50%" y="540" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="bold"
      fill="url(#tx)" text-anchor="middle">${name}</text>
    <text x="50%" y="620" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" fill="#cbd5e1" text-anchor="middle">NBA JASPER BOT</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function imageToStickerBuffer(buffer) {
  const sharp = await getSharp();
  if (!sharp) return null;
  return sharp(buffer)
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 85 })
    .toBuffer();
}

export async function stickerToImageBuffer(buffer) {
  const sharp = await getSharp();
  if (!sharp) return null;
  return sharp(buffer).png().toBuffer();
}
