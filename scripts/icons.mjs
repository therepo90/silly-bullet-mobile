// Draws the app's icon, the same as the desktop one (Theme::appIcon there), in every size. Usage: npm run icons
import { mkdir, rm } from 'node:fs/promises';
import sharp from 'sharp';

const GREEN = '#5fd38d';
const DARK = '#14161a';
const BULLET = `<g fill="${DARK}">
  <path d="M24 22H37Q50 23 54 32Q50 41 37 42H24Z"/>
  <rect x="9" y="25" width="11" height="4" rx="2"/><rect x="13" y="35" width="7" height="4" rx="2"/></g>`;
const svg = (content, box = '0 0 64 64') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${content}</svg>`;

const rounded = svg(`<rect x="2" y="2" width="60" height="60" rx="14" fill="${GREEN}"/>${BULLET}`);
const round = svg(`<circle cx="32" cy="32" r="30" fill="${GREEN}"/><g transform="translate(6.4 6.4) scale(.8)">${BULLET}</g>`);
// Android cuts adaptive icons to any shape: only the middle two thirds are safe.
const foreground = svg(BULLET, '-20 -20 104 104');

const RES = 'android/app/src/main/res';
const write = async (source, size, file) => {
  await sharp(Buffer.from(source), { density: 600 }).resize(size, size).png().toFile(file);
};

await write(rounded, 192, 'src/assets/icon.png');
for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const folder = `${RES}/mipmap-${density}`;
  await mkdir(folder, { recursive: true });
  await write(rounded, 48 * scale, `${folder}/ic_launcher.png`);
  await write(round, 48 * scale, `${folder}/ic_launcher_round.png`);
  await write(foreground, 108 * scale, `${folder}/ic_launcher_foreground.png`);
}

// The splash screen is the icon on the app's background; Android 12+ shows the launcher icon by itself.
const splash = async (width, height, file) => {
  const icon = await sharp(Buffer.from(rounded), { density: 600 }).resize(Math.round(Math.min(width, height) / 3)).png().toBuffer();
  await sharp({ create: { width, height, channels: 3, background: DARK } }).composite([{ input: icon }]).png().toFile(file);
};
for (const [density, [short, long]] of Object.entries({ mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] })) {
  await mkdir(`${RES}/drawable-port-${density}`, { recursive: true });
  await mkdir(`${RES}/drawable-land-${density}`, { recursive: true });
  await splash(short, long, `${RES}/drawable-port-${density}/splash.png`);
  await splash(long, short, `${RES}/drawable-land-${density}/splash.png`);
}
await splash(480, 320, `${RES}/drawable/splash.png`);
// The template's vector foreground would win over ours.
await rm(`${RES}/drawable-v24/ic_launcher_foreground.xml`, { force: true });
console.log('Icons written');
