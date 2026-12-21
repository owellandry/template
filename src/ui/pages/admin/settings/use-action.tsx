import { useState } from "react";

/** Estado común de un botón «Guardar»: pendiente, error y mensaje de éxito. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function run(task: () => Promise<string>) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      setMessage(await task());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pude completar la acción.");
    } finally {
      setPending(false);
    }
  }

  function fail(text: string) {
    setError(text);
    setMessage("");
  }

  return { pending, error, message, run, fail };
}

export function ActionStatus({ error, message }: { error: string; message: string }) {
  return (
    <>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {message ? <p className="coupon-ok" role="status">{message}</p> : null}
    </>
  );
}
