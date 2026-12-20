import type { EmailQueueMessage, KvStore, QueueProducer, R2BucketLike, R2ObjectLike } from "../../worker/env";
import { createGroupLimiters } from "../../worker/limits";
import { createRateLimiter } from "../../worker/rate-limit";
import type { AppDeps } from "../../worker/router";

export class FakeKv implements KvStore {
  readonly data = new Map<string, string>();
  async get(key: string): Promise<string | null> {
    return this.data.get(key) ?? null;
  }
  async put(key: string, value: string): Promise<void> {
    this.data.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
}

export class FakeR2 implements R2BucketLike {
  readonly objects = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  async get(key: string): Promise<R2ObjectLike | null> {
    const found = this.objects.get(key);
    if (!found) return null;
    return {
      body: new Response(found.bytes as BufferSource).body,
      httpEtag: `"${key}"`,
      httpMetadata: { contentType: found.contentType },
    };
  }
  async put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<void> {
    this.objects.set(key, {
      bytes: value instanceof Uint8Array ? value : new Uint8Array(value),
      contentType: options?.httpMetadata?.contentType,
    });
  }
  async head(key: string): Promise<unknown | null> {
    return this.objects.get(key) ?? null;
  }
}

export class FakeQueue implements QueueProducer<EmailQueueMessage> {
  readonly sent: EmailQueueMessage[] = [];
  async send(message: EmailQueueMessage): Promise<void> {
    this.sent.push(message);
  }
}

export type FetchCall = { url: string; method: string; headers: Record<string, string>; body: string };
export type FetchHandler = (call: FetchCall) => { status?: number; body?: unknown } | undefined;

/** fetch falso: registra las llamadas y responde con el primer manejador que reconozca la URL. */
export function fakeFetch(handler: FetchHandler): { fetch: typeof fetch; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, name) => {
      headers[name] = value;
    });
    const call: FetchCall = {
      url: String(input),
      method: (init?.method ?? "GET").toUpperCase(),
      headers,
      body: typeof init?.body === "string" ? init.body : "",
    };
    calls.push(call);
    const result = handler(call);
    if (!result) return new Response("no mock", { status: 599 });
    return new Response(result.body === undefined ? "" : JSON.stringify(result.body), {
      status: result.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch: impl as typeof fetch, calls };
}

export const CLOCK_START = Date.parse("2026-12-20T10:00:00.000Z");

export function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps & { clock: { ms: number }; logs: string[] } {
  const clock = { ms: CLOCK_START };
  const logs: string[] = [];
  let counter = 0;
  return {
    clock,
    logs,
    now: () => new Date(clock.ms),
    requests: createRateLimiter({ limit: 60, windowMs: 60_000, now: () => clock.ms }),
    failures: createRateLimiter({ limit: 5, windowMs: 600_000, now: () => clock.ms }),
    limiters: createGroupLimiters(() => clock.ms),
    logSink: (line) => logs.push(line),
    newId: () => `req-${++counter}`,
    ...overrides,
  };
}

export function request(
  path: string,
  init: { method?: string; body?: BodyInit | object; headers?: Record<string, string> } = {},
): Request {
  const headers: Record<string, string> = { "cf-connecting-ip": "1.2.3.4", ...(init.headers ?? {}) };
  let body: BodyInit | undefined;
  if (init.body !== undefined) {
    if (typeof init.body === "string" || init.body instanceof Uint8Array || init.body instanceof ArrayBuffer) {
      body = init.body as BodyInit;
    } else {
      body = JSON.stringify(init.body);
      headers["content-type"] ??= "application/json";
    }
  }
  return new Request(`https://tienda.example${path}`, {
    method: init.method ?? (body === undefined ? "GET" : "POST"),
    headers,
    body,
  });
}

export const ORDER_ID = "11111111-2222-3333-4444-555555555555";
