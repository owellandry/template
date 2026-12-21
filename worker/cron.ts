import { deliverOrderEmail } from "./emails-api";
import type { Env } from "./env";
import { createLogger } from "./logger";
import { serviceClient } from "./supabase";
import { runStockSync } from "./stock-sync";

export const CRON_CLEANUP = "0 3 * * *";
export const CRON_REMINDERS = "0 9 * * *";
export const CRON_STOCK = "30 4 * * *";

/** Llama a la RPC `cleanup_expired()` (ver docs/contracts/cron.md). */
export async function runCleanup(env: Env, fetchFn: typeof fetch): Promise<unknown> {
  const db = await serviceClient(env, fetchFn);
  if (!db) return { skipped: true };
  return db.rpc("cleanup_expired");
}

/** Recordatorio a los pedidos por transferencia sin pagar tras 24 h (y menos de 7 días). Un solo aviso por pedido. */
export async function runReminders(
  env: Env,
  fetchFn: typeof fetch,
  now: Date,
  options: { logSink?: (line: string) => void } = {},
): Promise<{ sent: number; skipped: boolean }> {
  const db = await serviceClient(env, fetchFn);
  if (!db) return { sent: 0, skipped: true };
  const older = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const newer = new Date(now.getTime() - 7 * 24 * 3600_000).toISOString();
  const pending = await db.select<{ id: string }>(
    "orders",
    `select=id&status=eq.nuevo&payment_method=eq.transferencia&created_at=lt.${encodeURIComponent(older)}&created_at=gt.${encodeURIComponent(newer)}&limit=200`,
  );
  let sent = 0;
  for (const order of pending) {
    try {
      const result = await deliverOrderEmail(
        env,
        fetchFn,
        { event: "recordatorio_pago", orderId: order.id },
        { fallbackUrl: env.PUBLIC_URL ?? "https://localhost", logSink: options.logSink },
      );
      if (result === "sent") sent += 1;
    } catch {
      // Se reintenta en la siguiente ejecución: no hay marca de "enviado".
    }
  }
  return { sent, skipped: false };
}

/** Handler `scheduled`: elige la tarea según la expresión cron que disparó la ejecución. */
export async function handleScheduled(
  cron: string,
  env: Env,
  fetchFn: typeof fetch = fetch,
  now: Date = new Date(),
  logSink?: (line: string) => void,
): Promise<void> {
  const log = createLogger(logSink, { job: cron });
  if (cron === CRON_REMINDERS) {
    const result = await runReminders(env, fetchFn, now, { logSink });
    log.log("info", "cron_reminders", result);
    return;
  }
  if (cron === CRON_STOCK) {
    const result = await runStockSync(env, fetchFn, now, { logSink });
    log.log("info", "cron_stock_sync", { skipped: result.skipped, feeds: result.results.length });
    return;
  }
  const result = await runCleanup(env, fetchFn);
  log.log("info", "cron_cleanup", { result: JSON.stringify(result) });
}
