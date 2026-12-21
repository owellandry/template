import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShop } from "@/application/shop/shop-context";
import { adminPages, kindLabels, searchCommands, SHORTCUTS, type Command } from "@/domain/command/commands";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Paleta de comandos del panel (Ctrl/Cmd+K) y ayuda de atajos (?).
 * Navega a páginas y busca piezas y pedidos. Todo se maneja con teclado.
 */
export function CommandPalette() {
  const navigate = useNavigate();
  const { products, orders } = useShop();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const titleId = useId();

  const commands = useMemo<Command[]>(() => {
    const pieces: Command[] = products.slice(0, 300).map((product) => ({
      id: `pz-${product.id}`,
      kind: "pieza",
      label: product.name,
      hint: `${product.supplierSku} · ${product.category}`,
      to: `/admin/productos/${product.id}`,
    }));
    const pedidos: Command[] = orders.slice(0, 300).map((order) => ({
      id: `pe-${order.id}`,
      kind: "pedido",
      label: order.number,
      hint: `${order.customerName} · ${order.customerEmail}`,
      to: `/admin/pedidos/${order.id}`,
    }));
    return [...adminPages, ...pieces, ...pedidos];
  }, [products, orders]);

  const results = useMemo(() => searchCommands(commands, query), [commands, query]);

  function remember() {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  function close() {
    setOpen(false);
    setHelp(false);
    setQuery("");
    setActive(0);
    opener.current?.focus();
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) close();
        else {
          remember();
          setHelp(false);
          setOpen(true);
        }
        return;
      }
      if (event.key === "?" && !isTyping(event.target) && !open && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        remember();
        setHelp(true);
      }
      if (event.key === "Escape" && (open || help)) close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (help) closeButton.current?.focus();
  }, [help]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  function go(command: Command | undefined) {
    if (!command) return;
    setOpen(false);
    setQuery("");
    setActive(0);
    navigate(command.to);
  }

  if (help) {
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: cerrar al hacer clic fuera es un extra; con teclado se cierra con Esc.
    <div role="presentation" className="palette-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
        <div className="shortcuts" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <h2 id={titleId}>Atajos de teclado</h2>
          <dl>
            {SHORTCUTS.map((shortcut) => (
              <div key={shortcut.keys} style={{ display: "contents" }}>
                <dt>
                  <kbd>{shortcut.keys}</kbd>
                </dt>
                <dd style={{ margin: 0 }}>{shortcut.description}</dd>
              </div>
            ))}
          </dl>
          <button ref={closeButton} className="btn solid" type="button" onClick={close}>
            Cerrar
          </button>
        </div>
      </div>
    );
  }

  if (!open) return null;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: cerrar al hacer clic fuera es un extra; con teclado se cierra con Esc.
    <div role="presentation" className="palette-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          aria-label="Buscar página, pieza o pedido"
          placeholder="Ir a una página, buscar una pieza o un pedido…"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((value) => Math.min(results.length - 1, value + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((value) => Math.max(0, value - 1));
            } else if (event.key === "Enter") {
              event.preventDefault();
              go(results[active]);
            } else if (event.key === "Tab") {
              event.preventDefault();
            }
          }}
        />
        {results.length === 0 ? (
          <p className="palette-empty" role="status">No encuentro nada con «{query}».</p>
        ) : (
          <div id={listId} role="listbox" aria-label="Resultados" className="palette-list">
            {results.map((command, index) => (
              <div
                key={command.id}
                id={`${listId}-${index}`}
                role="option"
                tabIndex={-1}
                aria-selected={index === active}
                onKeyDown={(event) => event.key === "Enter" && go(command)}
                onMouseMove={() => setActive(index)}
                onClick={() => go(command)}
              >
                <span>
                  {command.label}
                  {command.hint ? <small> · {command.hint}</small> : null}
                </span>
                <small>{kindLabels[command.kind]}</small>
              </div>
            ))}
          </div>
        )}
        <p className="palette-foot">↑ ↓ para moverte · Enter para abrir · Esc para cerrar · ? fuera de un campo, para ver los atajos</p>
      </div>
    </div>
  );
}
