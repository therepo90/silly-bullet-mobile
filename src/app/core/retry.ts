import { InjectionToken } from '@angular/core';

/** How hard file transfers try before they give up. */
export interface TransferOptions {
  readonly attempts: number;
  readonly retryDelayMs: number;
}

export const TRANSFER_OPTIONS = new InjectionToken<TransferOptions>('TRANSFER_OPTIONS', {
  providedIn: 'root',
  factory: () => ({ attempts: 4, retryDelayMs: 1500 }),
});

export class Retry {
  /** Waits longer after every failure. An aborted signal ends it at once. */
  public static async run<Result>(
    action: () => Promise<Result>,
    { attempts, retryDelayMs }: TransferOptions,
    signal: AbortSignal,
  ): Promise<Result> {
    for (let attempt = 1; ; attempt += 1) {
      signal.throwIfAborted();
      try {
        return await action();
      } catch (error) {
        if (attempt >= attempts || signal.aborted) throw error;
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      }
    }
  }
}
