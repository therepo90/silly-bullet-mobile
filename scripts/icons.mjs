// Makes the app's icons and splash screens in every size from assets/icon.png and assets/mark.png, which the desktop
// project draws (sillybullet-icon-export). Usage: npm run icons
import { mkdir, rm } from 'node:fs/promises';
import sharp from 'sharp';

const GREEN = '#5fd38d';
const DARK = '#14161a';
const RES = 'android/app/src/main/res';

const icon = (size) => sharp('assets/icon.png').resize(size, size).png();
/** The drawing alone, `share` of the picture wide, on nothing or on a green disc. */
const mark = async (size, share, disc) => {
  const side = Math.round(size * share);
  const drawing = await sharp('assets/mark.png').resize(side, side).png().toBuffer();
  const circle = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.47}" fill="${GREEN}"/></svg>`);
  const layers = [...(disc ? [{ input: circle }] : []), { input: drawing }];
  return sharp({ create: { width: size, height: size, channels: 4, background: '#00000000' } }).composite(layers).png();
};

await icon(192).toFile('src/assets/icon.png');
for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const folder = `${RES}/mipmap-${density}`;
  await mkdir(folder, { recursive: true });
  await icon(48 * scale).toFile(`${folder}/ic_launcher.png`);
  await (await mark(48 * scale, 0.84, true)).toFile(`${folder}/ic_launcher_round.png`);
  // Android cuts adaptive icons to any shape: only the middle two thirds are safe.
  await (await mark(108 * scale, 0.66, false)).toFile(`${folder}/ic_launcher_foreground.png`);
}

// The splash screen is the icon on the app's background; Android 12+ shows the launcher icon by itself.
const splash = async (width, height, file) => {
  const input = await icon(Math.round(Math.min(width, height) / 3)).toBuffer();
  await sharp({ create: { width, height, channels: 3, background: DARK } }).composite([{ input }]).png().toFile(file);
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
