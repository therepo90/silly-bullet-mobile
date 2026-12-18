import { Injectable, inject } from '@angular/core';
import { sha256 } from 'js-sha256';
import { ApiError, FETCH } from './api.service';
import type { Attachment } from './chat.models';
import { FileKinds } from './file-kind';
import { OriginalStore, type SavedFile } from './original-store';
import { Retry, TRANSFER_OPTIONS } from './retry';

/** Written to storage at once. A multiple of 3, so that the pieces can be joined as base64. */
const WRITE_BYTES = 1_500_000;

/**
 * Joins the parts of an attachment back into the original file in the phone's cache and checks its SHA-256 before giving
 * it out. Android empties the cache by itself when it needs space.
 */
@Injectable({ providedIn: 'root' })
export class DownloadService {
  private readonly fetch = inject(FETCH);
  private readonly store = inject(OriginalStore);
  private readonly options = inject(TRANSFER_OPTIONS);
  /** By digest: two taps must not write the same file twice. */
  private readonly running = new Map<string, Promise<string>>();

  public async open(attachment: Attachment, progress: (receivedBytes: number) => void): Promise<void> {
    await this.store.open(await this.original(attachment, progress));
  }

  public async share(attachment: Attachment, progress: (receivedBytes: number) => void): Promise<void> {
    await this.store.share(await this.original(attachment, progress));
  }

  public async save(attachment: Attachment, progress: (receivedBytes: number) => void): Promise<SavedFile> {
    return this.store.save(await this.original(attachment, progress), FileKinds.safeName(attachment.name));
  }

  public async openSaved(file: SavedFile): Promise<void> {
    await this.store.openSaved(file);
  }

  /** The path of the original in the cache, downloaded first when needed. */
  private async original(attachment: Attachment, progress: (receivedBytes: number) => void): Promise<string> {
    const path = `files/${attachment.sha256}/${FileKinds.safeName(attachment.name)}`;
    if ((await this.store.sizeOf(path)) === attachment.size) return path;
    const running = this.running.get(attachment.sha256);
    if (running !== undefined) return running;
    const download = Retry.run(() => this.download(attachment, path, progress), this.options, new AbortController().signal)
      .finally(() => this.running.delete(attachment.sha256));
    this.running.set(attachment.sha256, download);
    return download;
  }

  private async download(attachment: Attachment, path: string, progress: (receivedBytes: number) => void): Promise<string> {
    const unfinished = `${path}.part`;
    await this.store.create(unfinished);
    const hash = sha256.create();
    let received = 0;
    let buffer = new Uint8Array(0);
    const write = async (bytes: Uint8Array): Promise<void> => {
      if (bytes.length === 0) return;
      hash.update(bytes);
      await this.store.append(unfinished, bytes);
    };
    for (const part of attachment.parts) {
      for await (const chunk of this.read(part.url)) {
        const joined = new Uint8Array(buffer.length + chunk.length);
        joined.set(buffer);
        joined.set(chunk, buffer.length);
        const whole = joined.length - (joined.length % WRITE_BYTES);
        for (let start = 0; start < whole; start += WRITE_BYTES) await write(joined.subarray(start, start + WRITE_BYTES));
        buffer = joined.slice(whole);
        received += chunk.length;
        progress(received);
      }
    }
    await write(buffer);
    if (received !== attachment.size || hash.hex() !== attachment.sha256) {
      await this.store.remove(unfinished);
      throw new ApiError('The downloaded file differs from the original');
    }
    await this.store.rename(unfinished, path);
    return path;
  }

  private async *read(url: string): AsyncGenerator<Uint8Array> {
    const response = await this.fetch(url).catch(() => undefined);
    const reader = response?.ok ? response.body?.getReader() : undefined;
    if (reader === undefined) throw new ApiError('Downloading the file failed', response?.status);
    for (;;) {
      const { done, value } = await reader.read().catch(() => {
        throw new ApiError('Downloading the file failed');
      });
      if (done) return;
      yield value;
    }
  }
}
