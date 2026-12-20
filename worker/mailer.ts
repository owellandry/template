import type { Env } from "./env";

export type Email = { to: string; subject: string; html: string; text: string };

/** Puerto de envío de emails. `send` lanza si el proveedor rechaza el mensaje. */
export type Mailer = {
  readonly name: string;
  send(email: Email): Promise<{ id?: string }>;
};

/** Adaptador de Resend por fetch (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendMailer(apiKey: string, from: string, fetchFn: typeof fetch = fetch): Mailer {
  return {
    name: "resend",
    async send(email) {
      const response = await fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
      });
      if (!response.ok) throw new Error(`Resend respondió ${response.status}`);
      const body = (await response.json().catch(() => ({}))) as { id?: string };
      return { id: body.id };
    },
  };
}

/** Adaptador de desarrollo: escribe el email en la consola (sin datos personales salvo en `verbose`). */
export function createConsoleMailer(options: { verbose?: boolean; sink?: (line: string) => void } = {}): Mailer {
  const sink = options.sink ?? ((line: string) => console.log(line));
  return {
    name: "console",
    async send(email) {
      sink(
        JSON.stringify(
          options.verbose
            ? { event: "email", to: email.to, subject: email.subject, text: email.text }
            : { event: "email", subject: email.subject },
        ),
      );
      return {};
    },
  };
}

export function mailerFor(env: Env, fetchFn: typeof fetch = fetch, sink?: (line: string) => void): Mailer {
  if (env.RESEND_API_KEY && env.MAIL_FROM) return createResendMailer(env.RESEND_API_KEY, env.MAIL_FROM, fetchFn);
  return createConsoleMailer({ verbose: env.DEV_MODE === "true", sink });
}
