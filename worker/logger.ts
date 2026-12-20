/** Logs estructurados: un JSON por línea. Nunca incluyas datos personales (emails, nombres, direcciones, IP). */
export type LogLevel = "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null | undefined>;
export type LogSink = (line: string) => void;

export type Logger = {
  log(level: LogLevel, event: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
};

export function createLogger(sink: LogSink = (line) => console.log(line), base: LogFields = {}): Logger {
  return {
    log(level, event, fields = {}) {
      sink(JSON.stringify({ level, event, ...base, ...fields }));
    },
    child(fields) {
      return createLogger(sink, { ...base, ...fields });
    },
  };
}

export const silentLogger: Logger = { log() {}, child: () => silentLogger };
