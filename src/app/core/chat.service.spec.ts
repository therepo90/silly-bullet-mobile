import { TestBed } from '@angular/core/testing';
import { FakePartSender, FakeServer, type FakeRequest, message, until } from '../testing/fakes';
import { ApiService, FETCH } from './api.service';
import type { Message } from './chat.models';
import { ChatService } from './chat.service';
import { STREAM_TIMING } from './event-stream';
import { PartSender } from './part-sender';
import { TRANSFER_OPTIONS } from './retry';

describe('ChatService', () => {
  let history: Message[];
  let refuse: boolean;
  let revision: number;
  let server: FakeServer;
  let sender: FakePartSender;
  let chat: ChatService;

  const answer = ({ method, path, query, body }: FakeRequest): Response => {
    if (path === '/api/upload-token') return FakeServer.json({ token: 'upload', uploadUrl: 'http://files', partBytes: 4 });
    if (method === 'PATCH') return FakeServer.json({ message: { ...message(1, (body as Message).text), revision: 20 } });
    if (method === 'DELETE') return FakeServer.json({ id: 1, revision: 21 });
    if (method === 'POST') {
      if (refuse) return FakeServer.json({ error: 'no' }, 500);
      const sent = body as Message;
      const saved = { ...message(history.length + 1, sent.text), clientId: sent.clientId, attachment: sent.attachment };
      history.push(saved);
      server.push(saved); // the stream brings it as well as the answer
      return FakeServer.json({ message: saved }, 201);
    }
    const before = Number(query.get('before') ?? Infinity);
    const messages = history.filter(({ id }) => id < before).slice(-Number(query.get('limit')));
    return FakeServer.json({ messages, revision });
  };
  const texts = (): string[] => chat.messages().map(({ text }) => text);

  beforeEach(() => {
    history = [];
    refuse = false;
    revision = 0;
    server = new FakeServer(answer);
    sender = new FakePartSender();
    TestBed.configureTestingModule({
      providers: [
        { provide: FETCH, useValue: server.fetch },
        { provide: PartSender, useValue: sender },
        { provide: TRANSFER_OPTIONS, useValue: { attempts: 2, retryDelayMs: 1 } },
        { provide: STREAM_TIMING, useValue: { firstReconnectMs: 5, maxReconnectMs: 10, silenceMs: 5000 } },
      ],
    });
    TestBed.inject(ApiService).setToken('session');
    chat = TestBed.inject(ChatService);
  });

  afterEach(() => chat.stop());

  it('shows the history newest first and follows the stream from its revision', async () => {
    history = [message(4, 'a'), message(5, 'b')];
    revision = 8; // something was deleted after them
    chat.start();
    await until(() => chat.connected());
    expect(texts()).toEqual(['b', 'a']);
    const events = server.requests.find(({ path }) => path === '/api/events');
    expect(events?.query.get('since')).toBe('8');
    expect(events?.authorization).toBe('Bearer session');
  });

  it('loads 200 messages at a time', async () => {
    history = Array.from({ length: 250 }, (_, index) => message(index + 1, String(index + 1)));
    chat.start();
    await until(() => chat.messages().length > 0);
    expect(chat.messages().length).toBe(200);
    await chat.loadOlder();
    expect(chat.messages().length).toBe(250);
    expect(chat.messages().at(-1)?.id).toBe(1);
    expect(chat.hasOlder()).toBeFalse();
  });

  it('shows a sent message once', async () => {
    chat.start();
    await until(() => chat.connected());
    chat.sendText('hello');
    expect(chat.outgoing().length).toBe(1);
    await until(() => chat.messages().length > 0);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(texts()).toEqual(['hello']);
    expect(chat.outgoing()).toEqual([]);
  });

  it('retries with the same id, so nothing is sent twice', async () => {
    refuse = true;
    chat.sendText('hello');
    await until(() => chat.outgoing()[0]?.error === 'no');
    refuse = false;
    const { clientId } = chat.outgoing()[0]!;
    chat.retry(clientId);
    await until(() => history.length === 1);
    expect(history[0]?.clientId).toBe(clientId);
  });

  it('reconnects after the last received message', async () => {
    chat.start();
    await until(() => server.openStreams === 1);
    server.push(message(9, 'live'));
    await until(() => texts().length === 1);
    server.dropStreams();
    await until(() => server.openStreams === 1);
    const asked = server.requests.filter(({ path }) => path === '/api/events').map(({ query }) => query.get('since'));
    expect(asked).toEqual(['0', '9']);
  });

  it('opens a new connection when the phone wakes up', async () => {
    chat.start();
    await until(() => server.openStreams === 1);
    chat.resume();
    await until(() => server.requests.filter(({ path }) => path === '/api/events').length === 2);
    expect(server.openStreams).toBe(1);
  });

  it('sends a file in parts and then its message', async () => {
    chat.sendFiles([new File(['123456789'], 'film.mp4', { type: 'video/mp4' })]);
    await until(() => history.length === 1);
    expect(sender.sent.map(({ bytes }) => new TextDecoder().decode(bytes))).toEqual(['1234', '5678', '9']);
    expect(history[0]?.attachment?.parts.map(({ fileId }) => fileId)).toEqual(['part-1', 'part-2', 'part-3']);
  });

  it('does not send a file again when only its message failed', async () => {
    refuse = true;
    chat.sendFiles([new File(['1'], 'a.png')]);
    await until(() => chat.outgoing()[0]?.error === 'no');
    refuse = false;
    chat.retry(chat.outgoing()[0]!.clientId);
    await until(() => history.length === 1);
    expect(sender.sent.length).toBe(1);
  });

  it('edits and deletes, and a late stream event does not bring the message back', async () => {
    history = [message(1, 'tpyo')];
    chat.start();
    await until(() => server.openStreams === 1);
    await chat.edit(1, 'typo');
    expect(texts()).toEqual(['typo']);
    await chat.erase(1);
    expect(texts()).toEqual([]);
    server.push({ ...message(1, 'typo'), revision: 20 });
    server.push({ ...message(2, 'next'), revision: 22 });
    await until(() => texts().length > 0);
    expect(texts()).toEqual(['next']);
  });

  it('takes edits and deletions from other devices', async () => {
    history = [message(1, 'before'), message(2, 'gone')];
    chat.start();
    await until(() => server.openStreams === 1);
    server.push({ ...message(1, 'afterwards'), revision: 3 });
    server.push({ id: 2, revision: 4 });
    await until(() => texts().length === 1);
    expect(texts()).toEqual(['afterwards']);
  });

  it('does not show an edited message from before the loaded ones as new', async () => {
    history = Array.from({ length: 250 }, (_, index) => message(index + 1, String(index + 1)));
    chat.start();
    await until(() => server.openStreams === 1);
    server.push({ ...message(3, 'edited long ago'), revision: 300 });
    server.push({ ...message(251, 'new'), revision: 301 });
    await until(() => texts()[0] === 'new');
    expect(texts().length).toBe(201);
    expect(texts()).not.toContain('edited long ago');
  });

  it('forgets everything on sign-out', async () => {
    history = [message(1, 'secret')];
    chat.start();
    await until(() => chat.messages().length === 1);
    chat.stop();
    expect(chat.messages()).toEqual([]);
    expect(server.openStreams).toBe(0);
  });
});
