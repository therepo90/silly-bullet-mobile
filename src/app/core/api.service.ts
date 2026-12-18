import { Injectable, InjectionToken, inject } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../environments/environment';

const TIMEOUT_MS = 30_000;
const UNAUTHORIZED = 401;

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Replaced by a fake in tests. */
export const FETCH = new InjectionToken<Fetch>('FETCH', {
  providedIn: 'root',
  factory: () => (url, init) => fetch(url, init),
});

export class ApiError extends Error {
  public constructor(
    message: string,
    /** 0 when the server was not reached. */
    public readonly status = 0,
    public readonly code?: string,
  ) {
    super(message);
  }

  /** What to tell the user about anything that was thrown. */
  public static textOf(error: unknown): string {
    return error instanceof ApiError ? error.message : 'Something went wrong';
  }
}

/** Talks to the SillyBullet server as the signed-in user. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly fetch = inject(FETCH);
  private token = '';

  /** The server no longer accepts the session. */
  public readonly unauthorized = new Subject<void>();

  public setToken(token: string): void {
    this.token = token;
  }

  public get<Answer>(path: string, query: Record<string, string | number> = {}): Promise<Answer> {
    const search = new URLSearchParams(Object.entries(query).map(([name, value]) => [name, String(value)]));
    return this.request<Answer>(`${path}?${search}`, { method: 'GET' });
  }

  public post<Answer>(path: string, body: unknown): Promise<Answer> {
    return this.write<Answer>('POST', path, body);
  }

  public patch<Answer>(path: string, body: unknown): Promise<Answer> {
    return this.write<Answer>('PATCH', path, body);
  }

  public delete<Answer>(path: string): Promise<Answer> {
    return this.request<Answer>(path, { method: 'DELETE' });
  }

  private write<Answer>(method: string, path: string, body: unknown): Promise<Answer> {
    return this.request<Answer>(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  /** The live event stream; `signal` closes it. */
  public openEvents(sinceRevision: number, signal: AbortSignal): Promise<Response> {
    return this.send(`/api/events?since=${sinceRevision}`, { headers: { Accept: 'text/event-stream' }, signal });
  }

  private async request<Answer>(path: string, init: RequestInit): Promise<Answer> {
    const response = await this.send(path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await response.text();
    return (text === '' ? undefined : JSON.parse(text)) as Answer;
  }

  private async send(path: string, init: RequestInit): Promise<Response> {
    const { token } = this;
    const headers = new Headers(init.headers);
    if (token !== '') headers.set('Authorization', `Bearer ${token}`);
    let response: Response;
    try {
      response = await this.fetch(environment.serverUrl + path, { ...init, headers });
    } catch {
      throw new ApiError('Cannot reach the server');
    }
    if (response.ok) return response;

    const body = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
    // A late answer to a request of the previous session says nothing about the current one.
    if (response.status === UNAUTHORIZED && token !== '' && token === this.token) this.unauthorized.next();
    throw new ApiError(
      body.error ?? `The server answered with error ${response.status}`,
      response.status,
      body.code,
    );
  }
}
