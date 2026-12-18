import { Injectable, inject } from '@angular/core';
import { sha256 } from 'js-sha256';
import { ApiService } from './api.service';
import type { NewAttachment, UploadGrant } from './chat.models';
import { FileKinds } from './file-kind';
import { PartSender } from './part-sender';
import { Retry, TRANSFER_OPTIONS } from './retry';

/** Hashing this much takes a few milliseconds, so the screen stays responsive between slices. */
const HASH_SLICE_BYTES = 1_000_000;

/**
 * Sends a file, byte for byte, to upload-api, cut into parts because upload-api refuses files over 50 MB. Parts are read
 * from the phone's storage one at a time, so a film of any size fits in memory.
 */
@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly api = inject(ApiService);
  private readonly sender = inject(PartSender);
  private readonly options = inject(TRANSFER_OPTIONS);

  public async upload(file: File, progress: (sentBytes: number) => void, signal: AbortSignal): Promise<NewAttachment> {
    const description = FileKinds.describe(file.name, file.type);
    const hash = sha256.create();
    const parts: { fileId: string; size: number }[] = [];
    const { partBytes } = await Retry.run(() => this.grant(), this.options, signal);
    let sent = 0;
    do {
      const start = sent;
      const bytes = file.slice(start, start + partBytes);
      await this.addToHash(hash, bytes);
      const stored = bytes.size === file.size ? FileKinds.storedAs(description) : FileKinds.storedPart();
      const fileId = await Retry.run(
        // A fresh token for every attempt: a long upload outlives any single one.
        async () => {
          const grant = await this.grant();
          return this.sender.send({ grant, bytes, stored, signal, progress: (bytesSent) => progress(start + bytesSent) });
        },
        this.options,
        signal,
      );
      parts.push({ fileId, size: bytes.size });
      sent += bytes.size;
      progress(sent);
    } while (sent < file.size);
    return { ...description, size: file.size, sha256: hash.hex(), parts };
  }

  private grant(): Promise<UploadGrant> {
    return this.api.post<UploadGrant>('/api/upload-token', {});
  }

  private async addToHash(hash: ReturnType<typeof sha256.create>, bytes: Blob): Promise<void> {
    for (let start = 0; start < bytes.size; start += HASH_SLICE_BYTES) {
      hash.update(await bytes.slice(start, start + HASH_SLICE_BYTES).arrayBuffer());
    }
  }
}
