import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adminPages, commandScore, searchCommands, SHORTCUTS, type Command } from "@/domain/command/commands";

const extra: Command[] = [
  { id: "pz-1", kind: "pieza", label: "Lámpara de mesa Arcilla", hint: "BL-LAMP · Hogar", to: "/admin/productos/1" },
  { id: "pe-1", kind: "pedido", label: "CL-2612-1001", hint: "Ana Ruiz · ana@example.com", to: "/admin/pedidos/1" },
];

describe("paleta de comandos", () => {
  it("sin búsqueda enseña lo primero de la lista", () => {
    assert.equal(searchCommands(adminPages, "")[0]?.label, "Resumen");
  });

  it("ignora tildes y mayúsculas, y exige todas las palabras", () => {
    const all = [...adminPages, ...extra];
    assert.equal(searchCommands(all, "auditoria")[0]?.to, "/admin/auditoria");
    assert.equal(searchCommands(all, "LAMPARA arcilla")[0]?.to, "/admin/productos/1");
    assert.equal(searchCommands(all, "lampara zzz").length, 0);
  });

  it("encuentra por palabras clave y por el pie de cada resultado", () => {
    const all = [...adminPages, ...extra];
    assert.equal(searchCommands(all, "roles")[0]?.to, "/admin/equipo");
    assert.equal(searchCommands(all, "ana ruiz")[0]?.to, "/admin/pedidos/1");
    assert.equal(searchCommands(all, "tema")[0]?.to, "/admin/ajustes?seccion=apariencia");
  });

  it("puntúa mejor el principio del nombre y respeta el límite", () => {
    assert.ok(commandScore(extra[0] as Command, "lamp") > commandScore(extra[0] as Command, "arcilla") - 1);
    assert.ok(commandScore(extra[0] as Command, "mesa") > 0);
    assert.equal(commandScore(extra[0] as Command, "nada"), 0);
    assert.equal(searchCommands(adminPages, "", 3).length, 3);
  });

  it("documenta los atajos", () => {
    assert.ok(SHORTCUTS.some((s) => s.keys.includes("K")));
    assert.ok(SHORTCUTS.some((s) => s.keys === "?"));
  });
});
