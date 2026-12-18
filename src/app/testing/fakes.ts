import { Directory } from '@capacitor/filesystem';
import type { Attachment, Deletion, Message } from '../core/chat.models';
import type { Fetch } from '../core/api.service';
import { OriginalStore, type SavedFile } from '../core/original-store';
import { PartSender, type PartToSend } from '../core/part-sender';

export interface FakeRequest {
  readonly method: string;
  readonly path: string;
  readonly query: URLSearchParams;
  readonly body: unknown;
  readonly authorization: string | null;
}

/** Answers `fetch` from a function; event streams stay open and are written to with `push`. */
export class FakeServer {
  public readonly requests: FakeRequest[] = [];
  private streams: ReadableStreamDefaultController<Uint8Array>[] = [];

  public constructor(private readonly answer: (request: FakeRequest) => Response | Promise<Response>) {}

  public static json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status });
  }

  public readonly fetch: Fetch = async (address, init = {}) => {
    const url = new URL(address);
    const request: FakeRequest = {
      method: init.method ?? 'GET',
      path: url.pathname,
      query: url.searchParams,
      body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      authorization: new Headers(init.headers).get('Authorization'),
    };
    this.requests.push(request);
    if (request.path === '/api/events') return this.openStream(init.signal ?? undefined);
    return this.answer(request);
  };

  public get openStreams(): number {
    return this.streams.length;
  }

  public push(data: Message | Deletion): void {
    const type = 'text' in data ? 'message' : 'deleted';
    const bytes = new TextEncoder().encode(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    for (const stream of this.streams) stream.enqueue(bytes);
  }

  public dropStreams(): void {
    for (const stream of this.streams) stream.close();
    this.streams = [];
  }

  private openStream(signal: AbortSignal | undefined): Response {
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.streams.push(controller);
        signal?.addEventListener('abort', () => {
          if (!this.streams.includes(controller)) return;
          this.streams = this.streams.filter((stream) => stream !== controller);
          controller.error(signal.reason);
        });
      },
    });
    return new Response(body);
  }
}

/** Keeps what was sent; fails the first `failures` times. */
export class FakePartSender extends PartSender {
  public readonly sent: { bytes: Uint8Array; name: string; mime: string; token: string }[] = [];
  public failures = 0;

  public override async send({ grant, bytes, stored, progress }: PartToSend): Promise<string> {
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('broken');
    }
    progress(bytes.size);
    this.sent.push({ bytes: new Uint8Array(await bytes.arrayBuffer()), ...stored, token: grant.token });
    return `part-${this.sent.length}`;
  }
}

export class FakeOriginalStore extends OriginalStore {
  public readonly files = new Map<string, Uint8Array>();
  public readonly opened: string[] = [];

  public override async sizeOf(path: string): Promise<number | undefined> {
    return this.files.get(path)?.length;
  }

  public override async create(path: string): Promise<void> {
    this.files.set(path, new Uint8Array(0));
  }

  public override async append(path: string, bytes: Uint8Array): Promise<void> {
    this.files.set(path, new Uint8Array([...(this.files.get(path) ?? []), ...bytes]));
  }

  public override async rename(from: string, to: string): Promise<void> {
    this.files.set(to, this.files.get(from) ?? new Uint8Array(0));
    this.files.delete(from);
  }

  public override async remove(path: string): Promise<void> {
    this.files.delete(path);
  }

  public override async save(path: string, name: string): Promise<SavedFile> {
    this.files.set(`saved/${name}`, this.files.get(path) ?? new Uint8Array(0));
    return { directory: Directory.ExternalStorage, path: `saved/${name}`, place: 'Downloads' };
  }

  public override async open(path: string): Promise<void> {
    this.opened.push(path);
  }
}

export const message = (id: number, text: string, attachment: Attachment | null = null): Message => ({
  id,
  revision: id,
  clientId: `client-${id}`,
  deviceId: 'other',
  deviceName: 'PC',
  text,
  attachment,
  createdAt: '2026-12-18T10:00:00.000Z',
  editedAt: null,
});

/** Waits until something asynchronous has happened. */
export const until = async (condition: () => boolean): Promise<void> => {
  for (let i = 0; i < 400; i += 1) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`Never happened: ${condition.toString()}`);
};
