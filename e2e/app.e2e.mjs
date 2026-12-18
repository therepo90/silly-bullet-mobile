// Two phones (Chrome windows of a phone's size) talking through the real server and upload-api. Run by scripts/selftest.sh.
// E2E_SCREENSHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'patchright';
import sharp from 'sharp';

const APP = process.env.E2E_APP ?? 'http://localhost:8101';
const INBOX = process.env.E2E_INBOX ?? 'http://localhost:4111/mails';
const PASSWORD = 'correct horse battery';
const FILM_BYTES = 60_000_000; // over the 50 MB upload-api takes in one piece
const run = randomUUID().slice(0, 8);
const email = `mobile-${run}@example.com`;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

let browser;
let folder;
before(async () => {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  folder = await mkdtemp(join(tmpdir(), 'sillybullet-'));
});
after(async () => browser?.close());

const openPhone = async () => {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => console.error('page error:', error.message));
  await page.goto(APP);
  return page;
};
const picture = async (page, name) => {
  if (process.env.E2E_SCREENSHOTS) await page.screenshot({ path: join(process.env.E2E_SCREENSHOTS, `${name}.png`) });
};
const field = (page, label) => page.getByLabel(label, { exact: true });
const send = async (page, text) => {
  await field(page, 'Message').fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
};
const attach = async (page, kind, file) => {
  await page.getByRole('button', { name: 'Send files' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: kind }).click();
  await (await chooser).setFiles(file);
  await page.locator('ion-action-sheet').waitFor({ state: 'detached' });
};
const visiblePhoto = (page, name) => page.waitForFunction((alt) => [...document.querySelectorAll(`img[alt="${alt}"]`)]
  .some((image) => image.complete && image.naturalWidth > 0), name);

test('text, photo and film reach the other phone', { timeout: 110_000 }, async () => {
  const first = await openPhone();
  const second = await openPhone();

  await first.getByRole('button', { name: 'Create an account' }).click();
  await field(first, 'E-mail').fill(email);
  await field(first, 'Password').fill(PASSWORD);
  await picture(first, 'sign-up');
  await first.getByRole('button', { name: 'Create account' }).click();
  await field(first, 'Code from the e-mail').waitFor();
  const { mails } = await (await fetch(`${INBOX}?to=${encodeURIComponent(email)}`)).json();
  await field(first, 'Code from the e-mail').fill(/\d{8}/.exec(mails[0].body)[0]);
  await first.getByRole('button', { name: 'Confirm' }).click();
  await field(first, 'Message').waitFor();

  await field(second, 'E-mail').fill(email);
  await field(second, 'Password').fill('not the password');
  await second.getByRole('button', { name: 'Sign in' }).click();
  await second.getByText('Wrong e-mail or password').waitFor();
  await field(second, 'Password').fill(PASSWORD);
  await second.getByRole('button', { name: 'Sign in' }).click();
  await field(second, 'Message').waitFor();

  // Text, both ways, live
  await send(first, `Zażółć gęślą jaźń https://example.com/a?b=1\nsecond line`);
  await second.getByText('Zażółć gęślą jaźń').waitFor();
  assert.equal(await second.getByRole('link', { name: 'https://example.com/a?b=1' }).getAttribute('href'), 'https://example.com/a?b=1');
  await send(second, 'Got it');
  await first.getByText('Got it').waitFor();

  // Photo: seen on the other phone by itself
  const photo = join(folder, `photo-${run}.jpg`);
  await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#f2a65a' } })
    .composite([{ input: Buffer.from('<svg width="1600" height="1000"><circle cx="800" cy="620" r="260" fill="#2b4c7e"/></svg>') }])
    .jpeg().toFile(photo);
  await attach(first, 'Photos and films', photo);
  await visiblePhoto(second, `photo-${run}.jpg`);

  // Film: over upload-api's limit, random so that nothing can be deduplicated
  const film = join(folder, `film-${run}.mp4`);
  const filmBytes = randomBytes(FILM_BYTES);
  await writeFile(film, filmBytes);
  await attach(first, 'Files', film);
  await first.getByText('Sending…').waitFor();
  await picture(first, 'sending');
  await second.getByRole('button', { name: `film-${run}.mp4` }).waitFor({ timeout: 40_000 });
  await picture(second, 'chat');
  const download = second.waitForEvent('download', { timeout: 40_000 });
  await second.getByRole('button', { name: `film-${run}.mp4` }).click();
  assert.equal(sha256(await readFile(await (await download).path())), sha256(filmBytes));

  // Search: another letter case, then nothing
  await first.getByRole('button', { name: 'Search' }).click();
  const search = first.getByRole('searchbox');
  await search.fill('GĘŚLĄ');
  await first.getByText('Got it').waitFor({ state: 'detached' });
  await first.getByText('Zażółć gęślą jaźń').waitFor();
  await picture(first, 'search');
  await search.fill('100%_nothing');
  await first.getByText('Nothing found').waitFor();
  await first.getByRole('button', { name: 'Search' }).click();
  await first.getByText('Got it').waitFor();

  // Media: only the photo and the film; the photo opens big
  await second.getByRole('link', { name: 'Media' }).click();
  await second.locator('.grid').getByRole('button', { name: `photo-${run}.jpg` }).waitFor();
  assert.equal(await second.locator('.grid > *').count(), 2);
  await picture(second, 'media');
  await second.locator('.grid').getByRole('button', { name: `photo-${run}.jpg` }).click();
  await second.locator('app-photo-viewer').getByText(`photo-${run}.jpg`).waitFor();
  await second.waitForTimeout(500); // the dialog slides in
  await picture(second, 'photo');
  await second.getByRole('button', { name: 'Close' }).click();

  // A restarted app is still signed in and has the history; signing out ends at the login
  await first.reload();
  await first.getByText('Got it').waitFor();
  await first.getByRole('button', { name: 'Account' }).click();
  await first.getByRole('button', { name: 'Sign out' }).click();
  await first.getByRole('button', { name: 'Sign in' }).waitFor();
  assert.equal(await field(first, 'E-mail').inputValue(), email);
});
