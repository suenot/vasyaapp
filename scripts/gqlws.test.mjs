// The graphql-transport-ws client: handshake, auth payload, data, errors, end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { subscribeWs, wsUrl } from '../src/data/gqlws.ts';

class FakeWs {
  static last;
  constructor(url, protocol) {
    this.url = url;
    this.protocol = protocol;
    this.readyState = 0;
    this.sent = [];
    this.closed = null;
    FakeWs.last = this;
  }
  send(s) { this.sent.push(JSON.parse(s)); }
  close(code) { this.closed = code; this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.(); }
  push(msg) { this.onmessage?.({ data: JSON.stringify(msg) }); }
  drop(code) { this.readyState = 3; this.onclose?.({ code }); }
}

const sinkLog = () => {
  const log = [];
  return { log, sink: { next: (v) => log.push(['next', v]), error: (e) => log.push(['error', e]), complete: () => log.push(['complete']) } };
};
const opts = { WebSocketImpl: FakeWs, ackTimeoutMs: 1000, keepAliveMs: 60_000 };

test('maps the base URL to the socket URL', () => {
  assert.equal(wsUrl('http://127.0.0.1:8790'), 'ws://127.0.0.1:8790/api/v1/graphql/ws');
  assert.equal(wsUrl('https://x.example'), 'wss://x.example/api/v1/graphql/ws');
});

test('authenticates in connection_init and subscribes after the ack', () => {
  const { log, sink } = sinkLog();
  const stop = subscribeWs('ws://x', 'tok', 'subscription { a }', { since: 3 }, sink, opts);
  const ws = FakeWs.last;
  assert.equal(ws.protocol, 'graphql-transport-ws');
  ws.open();
  assert.deepEqual(ws.sent, [{ type: 'connection_init', payload: { Authorization: 'Bearer tok' } }]);
  ws.push({ type: 'connection_ack' });
  assert.deepEqual(ws.sent[1], { id: '1', type: 'subscribe', payload: { query: 'subscription { a }', variables: { since: 3 } } });
  ws.push({ type: 'ping' });
  assert.deepEqual(ws.sent[2], { type: 'pong' });
  ws.push({ id: '1', type: 'next', payload: { data: { a: 1 } } });
  assert.deepEqual(log, [['next', { a: 1 }]]);
  stop();
  assert.deepEqual(ws.sent.at(-1), { id: '1', type: 'complete' });
  assert.equal(ws.closed, 1000);
  ws.push({ id: '1', type: 'next', payload: { data: { a: 2 } } });
  assert.equal(log.length, 1);
});

test('GraphQL errors in a result end the subscription', () => {
  const { log, sink } = sinkLog();
  subscribeWs('ws://x', 't', 'q', {}, sink, opts);
  const ws = FakeWs.last;
  ws.open();
  ws.push({ type: 'connection_ack' });
  ws.push({ id: '1', type: 'next', payload: { errors: [{ message: 'nope' }] } });
  assert.equal(log[0][0], 'error');
  assert.equal(ws.closed, 1000);
});

test('a dropped socket reports one error', () => {
  const { log, sink } = sinkLog();
  subscribeWs('ws://x', 't', 'q', {}, sink, opts);
  const ws = FakeWs.last;
  ws.open();
  ws.drop(1006);
  ws.drop(1006);
  assert.equal(log.length, 1);
  assert.match(String(log[0][1]), /1006/);
});

test('complete from the server is reported once', () => {
  const { log, sink } = sinkLog();
  subscribeWs('ws://x', 't', 'q', {}, sink, opts);
  const ws = FakeWs.last;
  ws.open();
  ws.push({ type: 'connection_ack' });
  ws.push({ id: '1', type: 'complete' });
  ws.drop(1000);
  assert.deepEqual(log, [['complete']]);
});
