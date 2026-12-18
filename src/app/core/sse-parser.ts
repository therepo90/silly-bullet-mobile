export interface SseEvent {
  readonly type: string;
  readonly data: string;
}

/** Cuts a server-sent events stream, arriving in arbitrary chunks, into events. Comments are skipped. */
export class SseParser {
  private buffer = '';
  private type = '';
  private data: string[] = [];

  public feed(chunk: string): SseEvent[] {
    const events: SseEvent[] = [];
    const lines = (this.buffer + chunk).split('\n');
    this.buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      if (line === '') {
        if (this.data.length > 0) events.push({ type: this.type, data: this.data.join('\n') });
        this.type = '';
        this.data = [];
        continue;
      }
      const colon = line.indexOf(':');
      const field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'event') this.type = value;
      if (field === 'data') this.data.push(value);
    }
    return events;
  }
}
