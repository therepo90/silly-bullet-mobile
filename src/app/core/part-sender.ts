import { Injectable } from '@angular/core';
import { ApiError } from './api.service';
import type { FileDescription } from './file-kind';
import type { UploadGrant } from './chat.models';

const STALLED_MS = 60_000;

export interface PartToSend {
  readonly grant: UploadGrant;
  readonly bytes: Blob;
  readonly stored: FileDescription;
  readonly signal: AbortSignal;
  readonly progress: (sentBytes: number) => void;
}

/** Sends one piece of a file to upload-api; returns the id it got. Uses XHR, because fetch reports no progress. */
@Injectable({ providedIn: 'root' })
export class PartSender {
  public send({ grant, bytes, stored, signal, progress }: PartToSend): Promise<string> {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      const fail = (): void => reject(new ApiError('Sending the file failed', request.status));
      let stalled: ReturnType<typeof setTimeout>;
      const watch = (): void => {
        clearTimeout(stalled);
        stalled = setTimeout(() => request.abort(), STALLED_MS);
      };
      const abort = (): void => request.abort();
      signal.addEventListener('abort', abort, { once: true });

      request.upload.onprogress = ({ loaded }): void => {
        watch();
        progress(Math.min(loaded, bytes.size));
      };
      request.onload = (): void => {
        const saved = request.response as { id?: string; size?: number } | null;
        if (request.status === 200 && saved?.id !== undefined && saved.size === bytes.size) resolve(saved.id);
        else fail();
      };
      request.onerror = fail;
      request.onabort = fail;
      request.onloadend = (): void => {
        clearTimeout(stalled);
        signal.removeEventListener('abort', abort);
      };

      const form = new FormData();
      form.append('file', new Blob([bytes], { type: stored.mime }), stored.name);
      request.open('POST', grant.uploadUrl);
      request.responseType = 'json';
      request.setRequestHeader('Authorization', `Bearer ${grant.token}`);
      watch();
      request.send(form);
    });
  }
}
