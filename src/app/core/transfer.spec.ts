// UploadService and DownloadService.
import { TestBed } from '@angular/core/testing';
import { sha256 } from 'js-sha256';
import { FakeOriginalStore, FakePartSender, FakeServer } from '../testing/fakes';
import { FETCH } from './api.service';
import type { Attachment } from './chat.models';
import { DownloadService } from './download.service';
import { OriginalStore } from './original-store';
import { PartSender } from './part-sender';
import { TRANSFER_OPTIONS } from './retry';
import { UploadService } from './upload.service';

const PART_BYTES = 1000;
const bytesOf = (size: number): Uint8Array<ArrayBuffer> => Uint8Array.from({ length: size }, (_, index) => (index * 31) % 256);
const never = new AbortController().signal;

describe('file transfers', () => {
  let files: Map<string, Uint8Array<ArrayBuffer>>;
  let broken: number;
  let sender: FakePartSender;
  let store: FakeOriginalStore;

  beforeEach(() => {
    files = new Map();
    broken = 0;
    sender = new FakePartSender();
    store = new FakeOriginalStore();
    const server = new FakeServer(({ path }) => {
      if (path === '/api/upload-token') return FakeServer.json({ token: 'upload', uploadUrl: 'http://files', partBytes: PART_BYTES });
      if (broken > 0) {
        broken -= 1;
        return new Response('', { status: 500 });
      }
      return new Response(files.get(path));
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: FETCH, useValue: server.fetch },
        { provide: PartSender, useValue: sender },
        { provide: OriginalStore, useValue: store },
        { provide: TRANSFER_OPTIONS, useValue: { attempts: 3, retryDelayMs: 1 } },
      ],
    });
  });

  for (const [size, parts] of [[0, 1], [1000, 1], [2001, 3]] as const) {
    it(`uploads every byte of ${size} in ${parts} part(s)`, async () => {
      const original = bytesOf(size);
      const progress: number[] = [];
      const attachment = await TestBed.inject(UploadService).upload(new File([original], 'film.mp4'), (sent) => progress.push(sent), never);
      expect(sender.sent.flatMap(({ bytes }) => [...bytes])).toEqual([...original]);
      expect(attachment.parts.length).toBe(parts);
      expect(attachment.sha256).toBe(sha256(original));
      expect(attachment.mime).toBe('video/mp4');
      expect(progress.at(-1)).toBe(size);
    });
  }

  it('names whole files by type and parts neutrally', async () => {
    const upload = TestBed.inject(UploadService);
    await upload.upload(new File([bytesOf(5)], 'My photo.JPG'), () => undefined, never);
    await upload.upload(new File([bytesOf(5)], 'page.html', { type: 'text/html' }), () => undefined, never);
    await upload.upload(new File([bytesOf(1001)], 'film.mp4'), () => undefined, never);
    expect(sender.sent.map(({ name, mime }) => `${name} ${mime}`)).toEqual([
      'sillybullet.jpg image/jpeg',
      'sillybullet.html application/octet-stream',
      'sillybullet-part.bin application/octet-stream',
      'sillybullet-part.bin application/octet-stream',
    ]);
  });

  it('survives passing upload failures and then gives up', async () => {
    const upload = TestBed.inject(UploadService);
    sender.failures = 2;
    await expectAsync(upload.upload(new File(['x'], 'a.png'), () => undefined, never)).toBeResolved();
    sender.failures = 3;
    await expectAsync(upload.upload(new File(['x'], 'a.png'), () => undefined, never)).toBeRejected();
  });

  const stored = (first: Uint8Array<ArrayBuffer>, second: Uint8Array<ArrayBuffer>): Attachment => {
    files.set('/1', first).set('/2', second);
    return {
      name: 'film.mp4',
      mime: 'video/mp4',
      size: first.length + second.length,
      sha256: sha256(new Uint8Array([...first, ...second])),
      parts: [
        { fileId: '1', size: first.length, url: 'http://files/1' },
        { fileId: '2', size: second.length, url: 'http://files/2' },
      ],
    };
  };

  it('joins the parts after a failure, once', async () => {
    const attachment = stored(bytesOf(700), bytesOf(300));
    broken = 1;
    const downloads = TestBed.inject(DownloadService);
    await Promise.all([downloads.open(attachment, () => undefined), downloads.open(attachment, () => undefined)]);
    const path = `files/${attachment.sha256}/film.mp4`;
    expect([...store.files.keys()]).toEqual([path]);
    expect([...(store.files.get(path) ?? [])]).toEqual([...bytesOf(700), ...bytesOf(300)]);
    expect(store.opened).toEqual([path, path]);
  });

  it('saves the original under its own name', async () => {
    const attachment = { ...stored(bytesOf(7), bytesOf(3)), name: 'my/film.mp4' };
    const saved = await TestBed.inject(DownloadService).save(attachment, () => undefined);
    expect(saved.path).toBe('saved/my_film.mp4');
    expect(store.files.get(saved.path)?.length).toBe(10);
  });

  it('refuses a file that differs from the original', async () => {
    const attachment = { ...stored(bytesOf(10), bytesOf(10)), sha256: 'a'.repeat(64) };
    await expectAsync(TestBed.inject(DownloadService).open(attachment, () => undefined)).toBeRejectedWithError(/differs/);
    expect(store.files.size).toBe(0);
    expect(store.opened).toEqual([]);
  });
});
