import { Injectable, InjectionToken, inject } from '@angular/core';
import { ApiService } from './api.service';
import type { Deletion, Message } from './chat.models';
import { type SseEvent, SseParser } from './sse-parser';

export interface StreamTiming {
  readonly firstReconnectMs: number;
  readonly maxReconnectMs: number;
  /** The server sends a heartbeat every 20 s; silence for longer means a dead connection. */
  readonly silenceMs: number;
}

export const STREAM_TIMING = new InjectionToken<StreamTiming>('STREAM_TIMING', {
  providedIn: 'root',
  factory: () => ({ firstReconnectMs: 1000, maxReconnectMs: 15_000, silenceMs: 50_000 }),
});

export interface StreamListener {
  /** New or edited. */
  message(message: Message): void;
  deletion(deletion: Deletion): void;
  connected(connected: boolean): void;
}

/** Receives new, edited and deleted messages live. Reconnects by itself and continues after the last change. */
@Injectable({ providedIn: 'root' })
export class EventStream {
  private readonly api = inject(ApiService);
  private readonly timing = inject(STREAM_TIMING);
  private connection: AbortController | undefined;
  private wake: () => void = () => undefined;
  private generation = 0;

  public start(sinceRevision: number, listener: StreamListener): void {
    this.stop();
    void this.run(sinceRevision, listener, this.generation);
  }

  public stop(): void {
    this.generation += 1;
    this.reconnect();
  }

  /** Drops the connection and opens a new one now: after the phone slept, the old one may be dead without a sign. */
  public reconnect(): void {
    this.connection?.abort();
    this.wake();
  }

  private async run(sinceRevision: number, listener: StreamListener, generation: number): Promise<void> {
    let last = sinceRevision;
    let failures = 0;
    while (generation === this.generation) {
      const connection = new AbortController();
      this.connection = connection;
      try {
        for await (const { type, data } of this.read(last, connection, () => listener.connected(true))) {
          if (generation !== this.generation) return;
          const change = JSON.parse(data) as Message | Deletion;
          last = Math.max(last, change.revision);
          failures = 0;
          if (type === 'message') listener.message(change as Message);
          if (type === 'deleted') listener.deletion(change);
        }
      } catch {
        // Lost, refused or aborted: all the same, the loop tries again.
      }
      if (generation !== this.generation) return;
      listener.connected(false);
      const { firstReconnectMs, maxReconnectMs } = this.timing;
      // An abort of our own asks for a new connection at once.
      if (!connection.signal.aborted) await this.pause(Math.min(firstReconnectMs * 2 ** failures, maxReconnectMs));
      failures += 1;
    }
  }

  private async *read(since: number, connection: AbortController, opened: () => void): AsyncGenerator<SseEvent> {
    let silence = this.watchSilence(connection);
    try {
      const response = await this.api.openEvents(since, connection.signal);
      const reader = response.body?.getReader();
      if (reader === undefined) return;
      opened();
      const decoder = new TextDecoder();
      const parser = new SseParser();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        clearTimeout(silence);
        silence = this.watchSilence(connection);
        yield* parser.feed(decoder.decode(value, { stream: true }));
      }
    } finally {
      clearTimeout(silence);
    }
  }

  private watchSilence(connection: AbortController): ReturnType<typeof setTimeout> {
    return setTimeout(() => connection.abort(), this.timing.silenceMs);
  }

  private pause(milliseconds: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, milliseconds);
      this.wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
}
