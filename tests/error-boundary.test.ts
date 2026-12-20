import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorBoundary } from "@/ui/components/ErrorBoundary";

function renderWith(state: { error: Error | null }) {
  const boundary = new ErrorBoundary({ children: createElement("p", null, "contenido") });
  boundary.state = state;
  return renderToStaticMarkup(boundary.render() as never);
}

describe("error boundary", () => {
  it("guarda el error capturado", () => {
    const error = new Error("boom");
    assert.deepEqual(ErrorBoundary.getDerivedStateFromError(error), { error });
  });

  it("muestra a los hijos si no hay error", () => {
    assert.match(renderWith({ error: null }), /contenido/);
  });

  it("muestra una pantalla amable con recargar e inicio", () => {
    const html = renderWith({ error: new Error("boom") });
    assert.match(html, /role="alert"/);
    assert.match(html, /Recargar la página/);
    assert.match(html, /href="\/"/);
    assert.doesNotMatch(html, /contenido/);
  });
});
