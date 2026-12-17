// One attachment to a vasya-agent terminal session: a single-use ticket opens it, bytes go both ways,
// resize goes as JSON. The service sends the session's recent output first, then {op:"ready"}.
import { terminalSocketUrl } from './client';

export interface SocketEvents {
  onBytes(bytes: Uint8Array): void;
  onReady(info: { alive: boolean; exitCode: number | null }): void;
  onExit(code: number | null): void;
  /** The socket closed (not by close()): 4409 another window took the session, 4408 too slow, 4401 bad ticket. */
  onClose(code: number): void;
}

export class TerminalSocket {
  private ws: WebSocket;
  private size: { cols: number; rows: number } | null = null;
  private done = false;

  constructor(ticket: string, private ev: SocketEvents) {
    const ws = new WebSocket(terminalSocketUrl());
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      ws.send(JSON.stringify({ op: 'auth', ticket }));
      if (this.size) ws.send(JSON.stringify({ op: 'resize', ...this.size }));
    };
    ws.onmessage = (e: MessageEvent) => {
      if (typeof e.data !== 'string') return void this.ev.onBytes(new Uint8Array(e.data as ArrayBuffer));
      let m: { op?: unknown; alive?: unknown; exitCode?: unknown; code?: unknown } | null = null;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m?.op === 'ready') {
        this.ev.onReady({ alive: m.alive !== false, exitCode: typeof m.exitCode === 'number' ? m.exitCode : null });
      } else if (m?.op === 'exit') {
        this.ev.onExit(typeof m.code === 'number' ? m.code : null);
      }
    };
    ws.onclose = (e: CloseEvent) => {
      if (this.done) return;
      this.done = true;
      this.ev.onClose(e.code);
    };
    this.ws = ws;
  }

  send(bytes: Uint8Array<ArrayBuffer>): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(bytes);
  }

  resize(cols: number, rows: number): void {
    this.size = { cols, rows };
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ op: 'resize', cols, rows }));
  }

  close(): void {
    this.done = true;
    this.ws.close(1000);
  }
}
