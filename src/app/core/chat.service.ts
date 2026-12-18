import { Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { ApiError, ApiService } from './api.service';
import type { Deletion, Message, NewAttachment, Outgoing } from './chat.models';
import { EventStream } from './event-stream';
import { UploadService } from './upload.service';

const PAGE_SIZE = 200;
const HISTORY_RETRY_MS = 3000;

/** The conversation of the signed-in user: history, live messages, and messages being sent. */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly api = inject(ApiService);
  private readonly events = inject(EventStream);
  private readonly uploads = inject(UploadService);

  /** By message id; also of deleted ones, so that a late answer does not bring them back. */
  private readonly revisions = new Map<number, number>();
  private readonly uploadQueue: string[] = [];
  private currentUpload: { readonly clientId: string; readonly abort: AbortController } | undefined;
  private loading = false;
  /** Changes with every sign-in and sign-out; answers to an earlier one are dropped. */
  private generation = 0;

  /** Newest first, as the screen shows them from the bottom up. */
  public readonly messages = signal<readonly Message[]>([]);
  /** Newest first. */
  public readonly outgoing = signal<readonly Outgoing[]>([]);
  public readonly connected = signal(false);
  public readonly hasOlder = signal(false);
  /** For lists of their own, such as search results. */
  public readonly edited = new Subject<Message>();
  public readonly deleted = new Subject<number>();

  public start(): void {
    this.stop();
    void this.loadNewest(this.generation);
  }

  public stop(): void {
    this.generation += 1;
    this.events.stop();
    this.currentUpload?.abort.abort();
    this.currentUpload = undefined;
    this.uploadQueue.length = 0;
    this.revisions.clear();
    this.loading = false;
    this.messages.set([]);
    this.outgoing.set([]);
    this.connected.set(false);
    this.hasOlder.set(false);
  }

  /** To call when the app comes back to the screen. */
  public resume(): void {
    this.events.reconnect();
  }

  public async loadOlder(): Promise<void> {
    const oldest = this.messages().at(-1);
    if (!this.hasOlder() || this.loading || oldest === undefined) return;
    const { generation } = this;
    this.loading = true;
    try {
      const { messages } = await this.page({ before: oldest.id });
      if (generation === this.generation) this.addPage(messages);
    } catch {
      // Scrolling asks again.
    } finally {
      if (generation === this.generation) this.loading = false;
    }
  }

  public sendText(text: string): void {
    if (text.trim() === '') return;
    const clientId = crypto.randomUUID();
    this.outgoing.update((list) => [{ clientId, text, sentBytes: 0 }, ...list]);
    void this.post(clientId);
  }

  /** Files go one after another, so that ten films do not compete for the connection. */
  public sendFiles(files: readonly File[]): void {
    for (const file of files) {
      const clientId = crypto.randomUUID();
      this.outgoing.update((list) => [{ clientId, text: '', file, sentBytes: 0 }, ...list]);
      this.uploadQueue.push(clientId);
    }
    void this.uploadNext();
  }

  public retry(clientId: string): void {
    const item = this.find(clientId);
    if (item?.error === undefined) return;
    this.change(clientId, { error: undefined });
    if (item.file === undefined || item.attachment !== undefined) {
      void this.post(clientId);
    } else {
      this.uploadQueue.push(clientId);
      void this.uploadNext();
    }
  }

  /** Changes the text of a message on every device. */
  public async edit(id: number, text: string): Promise<void> {
    const { message } = await this.api.patch<{ message: Message }>(`/api/messages/${id}`, { text });
    this.accept(message);
  }

  /** Deletes a message on every device. */
  public async erase(id: number): Promise<void> {
    this.acceptDeletion(await this.api.delete<Deletion>(`/api/messages/${id}`));
  }

  /** Cancels a message that is still being sent, or forgets a failed one. */
  public discard(clientId: string): void {
    const queued = this.uploadQueue.indexOf(clientId);
    if (queued >= 0) this.uploadQueue.splice(queued, 1);
    this.remove(clientId);
    if (this.currentUpload?.clientId === clientId) this.currentUpload.abort.abort();
  }

  private async loadNewest(generation: number): Promise<void> {
    try {
      const { messages, revision } = await this.page({});
      if (generation !== this.generation) return;
      this.addPage(messages);
      this.events.start(revision, {
        message: (message) => this.accept(message),
        deletion: (deletion) => this.acceptDeletion(deletion),
        connected: (connected) => this.connected.set(connected),
      });
    } catch {
      setTimeout(() => {
        if (generation === this.generation) void this.loadNewest(generation);
      }, HISTORY_RETRY_MS);
    }
  }

  /** Oldest first, as the server sends it. */
  private page(query: { before?: number }): Promise<{ messages: Message[]; revision: number }> {
    return this.api.get('/api/messages', { limit: PAGE_SIZE, ...query });
  }

  private addPage(page: readonly Message[]): void {
    const added = page.filter(({ id }) => !this.revisions.has(id));
    for (const { id, revision } of added) this.revisions.set(id, revision);
    this.hasOlder.set(page.length === PAGE_SIZE);
    this.messages.update((list) => [...list, ...[...added].reverse()]);
  }

  /** A new or edited message, from the stream or from the answer to a request: both bring it. */
  private accept(message: Message): void {
    const known = this.revisions.get(message.id);
    if (known !== undefined && known >= message.revision) return;
    // An edited message from before the loaded ones comes when the user scrolls to it.
    const isOlder = this.hasOlder() && message.id < (this.messages().at(-1)?.id ?? 0);
    if (known === undefined && !isOlder) {
      this.messages.update((list) => [message, ...list]);
    } else {
      this.messages.update((list) => list.map((item) => (item.id === message.id ? message : item)));
      this.edited.next(message);
    }
    if (known !== undefined || !isOlder) this.revisions.set(message.id, message.revision);
    this.remove(message.clientId);
  }

  private acceptDeletion({ id, revision }: Deletion): void {
    this.revisions.set(id, revision);
    this.messages.update((list) => list.filter((message) => message.id !== id));
    this.deleted.next(id);
  }

  private async uploadNext(): Promise<void> {
    const clientId = this.currentUpload === undefined ? this.uploadQueue.shift() : undefined;
    const file = clientId === undefined ? undefined : this.find(clientId)?.file;
    if (clientId === undefined || file === undefined) return;
    const { generation } = this;
    const upload = { clientId, abort: new AbortController() };
    this.currentUpload = upload;
    try {
      const progress = (sentBytes: number): void => this.change(clientId, { sentBytes });
      const attachment = await this.uploads.upload(file, progress, upload.abort.signal);
      this.change(clientId, { attachment });
      await this.post(clientId);
    } catch (error) {
      this.change(clientId, { error: ApiError.textOf(error) });
    }
    if (generation !== this.generation) return;
    this.currentUpload = undefined;
    void this.uploadNext();
  }

  private async post(clientId: string): Promise<void> {
    const { generation } = this;
    const item = this.find(clientId);
    if (item === undefined) return;
    const attachment: NewAttachment | null = item.attachment ?? null;
    try {
      const { message } = await this.api.post<{ message: Message }>('/api/messages', {
        clientId,
        text: item.text,
        attachment,
      });
      if (generation === this.generation) this.accept(message);
    } catch (error) {
      this.change(clientId, { error: ApiError.textOf(error) });
    }
  }

  private find(clientId: string): Outgoing | undefined {
    return this.outgoing().find((item) => item.clientId === clientId);
  }

  private change(clientId: string, changes: Partial<Outgoing>): void {
    this.outgoing.update((list) => list.map((item) => (item.clientId === clientId ? { ...item, ...changes } : item)));
  }

  private remove(clientId: string): void {
    this.outgoing.update((list) => list.filter((item) => item.clientId !== clientId));
  }
}
