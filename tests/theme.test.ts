import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyTheme, cacheTheme, readCachedTheme, type ThemeTarget } from "@/application/theme/apply-theme";
import { AA_NORMAL, contrastRatio, meetsAA, relativeLuminance } from "@/domain/theme/contrast";
import {
  FONT_PAIRS,
  contrastChecks,
  defaultTheme,
  fontsUrl,
  migrateTheme,
  themeContrastIssues,
  themeCssVars,
  themeProblem,
} from "@/domain/theme/theme";
import { MemoryStorage } from "./helpers/memory-storage";

describe("contraste", () => {
  it("calcula los extremos y valores conocidos", () => {
    assert.equal(contrastRatio("#000000", "#ffffff").toFixed(2), "21.00");
    assert.equal(contrastRatio("#ffffff", "#ffffff").toFixed(2), "1.00");
    assert.equal(contrastRatio("#777777", "#ffffff").toFixed(2), "4.48");
    assert.equal(contrastRatio("#767676", "#ffffff") >= AA_NORMAL, true);
    assert.equal(relativeLuminance("#000000"), 0);
    assert.throws(() => relativeLuminance("rojo"));
  });

  it("es simétrico y distingue texto normal de grande", () => {
    assert.equal(contrastRatio("#123456", "#fedcba"), contrastRatio("#fedcba", "#123456"));
    assert.equal(meetsAA(3.2), false);
    assert.equal(meetsAA(3.2, true), true);
  });

  it("el tema de fábrica cumple AA", () => {
    assert.deepEqual(themeContrastIssues(defaultTheme()), []);
    assert.ok(contrastChecks(defaultTheme()).every((check) => check.ok));
  });

  it("avisa de los pares que no llegan", () => {
    const theme = defaultTheme();
    theme.colors.soft = "#cccccc";
    theme.colors.ink = "#333333";
    theme.colors.accent = "#222222";
    const issues = themeContrastIssues(theme);
    assert.ok(issues.some((line) => line.includes("Texto secundario sobre el fondo")));
    assert.ok(issues.some((line) => line.includes("Texto sobre el acento")));
  });
});

describe("tema: migración y validación", () => {
  it("lo roto o ausente da el tema de fábrica", () => {
    assert.deepEqual(migrateTheme(null), defaultTheme());
    assert.deepEqual(migrateTheme("x"), defaultTheme());
    assert.deepEqual(migrateTheme({ version: 99, colors: { ink: "#111111" } }), defaultTheme());
    assert.deepEqual(migrateTheme({ version: 0 }), defaultTheme());
  });

  it("conserva lo válido y sustituye lo inválido", () => {
    const theme = migrateTheme({
      version: 1,
      colors: { ink: "#112233", paper: "no-es-color" },
      fontPair: "editorial",
      radius: "cuadrado",
      header: "centrado",
      footer: "oscuro",
      announcement: "Hola",
      showAnnouncement: false,
      footerLinks: [
        { label: "Blog", url: "https://blog.example" },
        { label: "Malo", url: "javascript:alert(1)" },
        { label: "", url: "/x" },
        { label: "Interno", url: "/legal/privacidad" },
      ],
    });
    assert.equal(theme.colors.ink, "#112233");
    assert.equal(theme.colors.paper, defaultTheme().colors.paper);
    assert.equal(theme.fontPair, "editorial");
    assert.equal(theme.radius, "redondo");
    assert.equal(theme.header, "centrado");
    assert.equal(theme.footer, "oscuro");
    assert.equal(theme.showAnnouncement, false);
    assert.deepEqual(theme.footerLinks.map((link) => link.label), ["Blog", "Interno"]);
  });

  it("limita el anuncio y rechaza enlaces inseguros al validar", () => {
    const theme = defaultTheme();
    theme.footerLinks = [{ label: "x", url: "http://inseguro.example" }];
    assert.match(themeProblem(theme) ?? "", /empezar por/);
    theme.footerLinks = [{ label: "Ok", url: "/ayuda" }];
    assert.equal(themeProblem(theme), null);
    assert.equal(migrateTheme({ version: 1, announcement: "a".repeat(500) }).announcement.length, 140);
  });

  it("genera las variables CSS y la URL de fuentes de Google", () => {
    const theme = defaultTheme();
    theme.fontPair = "moderna";
    theme.radius = "recto";
    const vars = themeCssVars(theme);
    assert.equal(vars["--ink"], "#000000");
    assert.equal(vars["--radius-card"], "4px");
    assert.match(vars["--font-serif"] ?? "", /Space Grotesk/);
    assert.match(fontsUrl(theme), /^https:\/\/fonts\.googleapis\.com\/css2\?family=Space\+Grotesk/);
    assert.ok(FONT_PAIRS.every((pair) => /^family=/.test(pair.query)));
  });
});

function fakeDoc() {
  const props = new Map<string, string>();
  const attrs = new Map<string, string>();
  const links: Array<{ id: string; rel: string; href: string; setAttribute(name: string, value: string): void }> = [];
  const doc: ThemeTarget = {
    documentElement: {
      style: {
        setProperty: (name, value) => void props.set(name, value),
        removeProperty: (name) => void props.delete(name),
      },
      setAttribute: (name, value) => void attrs.set(name, value),
    },
    getElementById: (id) => links.find((link) => link.id === id) ?? null,
    createElement: () => {
      const link = {
        id: "",
        rel: "",
        href: "",
        setAttribute(name: string, value: string) {
          if (name === "href") link.href = value;
        },
      };
      return link;
    },
    head: { appendChild: (node) => void links.push(node as (typeof links)[number]) },
  };
  return { doc, props, attrs, links };
}

describe("aplicar el tema", () => {
  it("pone variables, variantes y carga la tipografía solo si no es la de fábrica", () => {
    const { doc, props, attrs, links } = fakeDoc();
    applyTheme(defaultTheme(), doc);
    assert.equal(props.get("--terra"), "#ff993e");
    assert.equal(attrs.get("data-header"), "clasico");
    assert.equal(links.length, 0);

    const custom = defaultTheme();
    custom.fontPair = "clasica";
    custom.header = "minimal";
    applyTheme(custom, doc);
    assert.equal(attrs.get("data-header"), "minimal");
    assert.equal(links.length, 1);
    assert.match(links[0]?.href ?? "", /Playfair/);

    custom.fontPair = "humanista";
    applyTheme(custom, doc);
    assert.equal(links.length, 1, "reutiliza el mismo <link>");
    assert.match(links[0]?.href ?? "", /Lora/);
  });

  it("guarda y lee el tema en caché", () => {
    const storage = new MemoryStorage();
    assert.equal(readCachedTheme(storage), null);
    const theme = defaultTheme();
    theme.colors.accent = "#00cfb5";
    cacheTheme(theme, storage);
    assert.equal(readCachedTheme(storage)?.colors.accent, "#00cfb5");
    storage.setItem("casa-lote-theme", "{roto");
    assert.equal(readCachedTheme(storage), null);
  });
});
