import { inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, ApiService } from './api.service';
import type { Message } from './chat.models';
import { ChatService } from './chat.service';

const PAGE_SIZE = 60;

/** `search`: in the text or file name; `kind`: only photos and films. */
export type MessageFilter = { readonly search: string } | { readonly kind: 'media' };

/**
 * Pages through the messages that match a filter, in the whole history: the server has it, the phone may not.
 * Every page that searches has its own; create it in an injection context.
 */
export class MessageFinder {
  private readonly api = inject(ApiService);
  private filter: MessageFilter = { kind: 'media' };
  /** Tells the answers to the current search from late ones. */
  private generation = 0;

  /** Newest first. */
  public readonly matches = signal<readonly Message[]>([]);
  public readonly hasOlder = signal(false);
  public readonly loading = signal(false);
  public readonly error = signal('');

  public constructor() {
    const chat = inject(ChatService);
    chat.edited.pipe(takeUntilDestroyed()).subscribe((message) => {
      this.matches.update((list) => list.map((item) => (item.id === message.id ? message : item)));
    });
    chat.deleted.pipe(takeUntilDestroyed()).subscribe((id) => {
      this.matches.update((list) => list.filter((item) => item.id !== id));
    });
  }

  public async start(filter: MessageFilter): Promise<void> {
    this.stop();
    this.filter = filter;
    this.hasOlder.set(true);
    await this.loadOlder();
  }

  public stop(): void {
    this.generation += 1;
    this.matches.set([]);
    this.hasOlder.set(false);
    this.loading.set(false);
    this.error.set('');
  }

  public async loadOlder(): Promise<void> {
    if (!this.hasOlder() || this.loading()) return;
    const { generation } = this;
    const before = this.matches().at(-1)?.id;
    this.loading.set(true);
    this.error.set('');
    try {
      const { messages } = await this.api.get<{ messages: Message[] }>('/api/messages', {
        limit: PAGE_SIZE,
        ...this.filter,
        ...(before === undefined ? {} : { before }),
      });
      if (generation !== this.generation) return;
      this.hasOlder.set(messages.length === PAGE_SIZE);
      this.matches.update((list) => [...list, ...messages.reverse()]);
    } catch (error) {
      if (generation === this.generation) this.error.set(ApiError.textOf(error));
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
}
