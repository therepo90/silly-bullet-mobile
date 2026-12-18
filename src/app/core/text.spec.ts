// The small pure helpers: SseParser, LinkText, FileKinds.
import { FILE_KIND, FileKinds } from './file-kind';
import { LinkText } from './link-text';
import { SseParser } from './sse-parser';

describe('SseParser', () => {
  it('joins events cut anywhere', () => {
    const stream = ': heartbeat\n\nevent: message\r\nid: 1\ndata: {"a":\ndata: 1}\n\n';
    for (let cut = 0; cut <= stream.length; cut += 1) {
      const parser = new SseParser();
      const events = [...parser.feed(stream.slice(0, cut)), ...parser.feed(stream.slice(cut))];
      expect(events).toEqual([{ type: 'message', data: '{"a":\n1}' }]);
    }
  });
});

describe('LinkText', () => {
  it('links addresses without the punctuation after them', () => {
    expect(LinkText.split('see https://a.example/b?c=1.\nbye')).toEqual([
      { text: 'see ' },
      { text: 'https://a.example/b?c=1', link: 'https://a.example/b?c=1' },
      { text: '.\nbye' },
    ]);
  });

  it('does not link other schemes', () => {
    const text = 'javascript:alert(1) file:///etc/passwd https://';
    expect(LinkText.split(text)).toEqual([{ text }]);
  });
});

describe('FileKinds', () => {
  it('judges by the extension', () => {
    expect(FileKinds.of('a.JPG')).toBe(FILE_KIND.Image);
    expect(FileKinds.of('a.mp4')).toBe(FILE_KIND.Video);
    expect(FileKinds.of('a.mp4.apk')).toBe(FILE_KIND.Other);
    expect(FileKinds.isSafeToOpen('a.mp4.apk')).toBeFalse();
    expect(FileKinds.isDrawable('a.heic')).toBeFalse();
  });

  it('gives a picked file without an extension the one of its type', () => {
    expect(FileKinds.describe('1000001', 'image/jpeg')).toEqual({ name: '1000001.jpg', mime: 'image/jpeg' });
    expect(FileKinds.describe('notes.txt', '')).toEqual({ name: 'notes.txt', mime: 'application/octet-stream' });
  });

  it('makes names safe and keeps the extension of a long one', () => {
    expect(FileKinds.safeName('../a\\b:c.png')).toBe('__a_b_c.png');
    expect(FileKinds.safeName('zażółć.jpg')).toBe('zażółć.jpg');
    expect(FileKinds.safeName(`${'x'.repeat(300)}.mp4`)).toMatch(/^x{116}\.mp4$/);
  });
});
