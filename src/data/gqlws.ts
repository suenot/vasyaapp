/**
 * A minimal graphql-transport-ws client for one subscription per socket
 * (the protocol of the `graphql-ws` package, which vasya-server speaks at
 * /api/v1/graphql/ws). The token goes in the connection_init payload: a
 * browser WebSocket cannot send an Authorization header.
 */

export interface Sink<T> {
  next(value: T): void;
  error(err: unknown): void;
  complete(): void;
}

export interface WsOptions {
  /** Give up when the server does not acknowledge the connection in time. */
  ackTimeoutMs?: number;
  /** Ping this often; a socket silent for two intervals is treated as dead. */
  keepAliveMs?: number;
  WebSocketImpl?: typeof WebSocket;
}

export function wsUrl(baseUrl: string, path = '/api/v1/graphql/ws'): string {
  return baseUrl.replace(/^http/, 'ws') + path;
}

/** Start the subscription; the returned function ends it. No callback runs after the end. */
export function subscribeWs<T>(
  url: string,
  token: string,
  query: string,
  variables: Record<string, unknown>,
  sink: Sink<T>,
  opts: WsOptions = {},
): () => void {
  const WS = opts.WebSocketImpl ?? WebSocket;
  const keepAlive = opts.keepAliveMs ?? 20_000;
  let ended = false;
  let lastSeen = Date.now();
  const ws = new WS(url, 'graphql-transport-ws');
  const send = (msg: unknown) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(msg));
  };
  const stop = () => {
    ended = true;
    clearTimeout(ackTimer);
    clearInterval(pinger);
  };
  const finish = (report: () => void) => {
    if (ended) return;
    stop();
    try {
      ws.close(1000);
    } catch {
      // already closed
    }
    report();
  };
  const ackTimer = setTimeout(
    () => finish(() => sink.error(new Error('graphql-ws: no connection_ack'))),
    opts.ackTimeoutMs ?? 10_000,
  );
  const pinger = setInterval(() => {
    if (Date.now() - lastSeen > 2 * keepAlive) {
      finish(() => sink.error(new Error('graphql-ws: connection went silent')));
    } else {
      send({ type: 'ping' });
    }
  }, keepAlive);

  ws.onopen = () => send({ type: 'connection_init', payload: { Authorization: `Bearer ${token}` } });
  ws.onmessage = (ev: MessageEvent) => {
    if (ended) return;
    lastSeen = Date.now();
    let msg: { type?: string; payload?: any };
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    switch (msg.type) {
      case 'connection_ack':
        clearTimeout(ackTimer);
        send({ id: '1', type: 'subscribe', payload: { query, variables } });
        break;
      case 'ping':
        send({ type: 'pong' });
        break;
      case 'next':
        if (msg.payload?.errors?.length) finish(() => sink.error(msg.payload.errors));
        else sink.next(msg.payload?.data as T);
        break;
      case 'error':
        finish(() => sink.error(msg.payload));
        break;
      case 'complete':
        finish(() => sink.complete());
        break;
    }
  };
  ws.onclose = (ev: CloseEvent) => finish(() => sink.error(new Error(`graphql-ws: closed (${ev.code})`)));

  return () => {
    if (ended) return;
    stop();
    send({ id: '1', type: 'complete' });
    try {
      ws.close(1000);
    } catch {
      // already closed
    }
  };
}
