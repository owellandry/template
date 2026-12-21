/** Manifest de la PWA del panel: instalable aparte de la tienda, con su propio ámbito y nombre. */
export type WebManifest = {
  name: string;
  short_name: string;
  description: string;
  lang: string;
  start_url: string;
  scope: string;
  display: "standalone";
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

export const ADMIN_SCOPE = "/admin";

export function adminManifest(brandName: string): WebManifest {
  const brand = brandName.trim().slice(0, 40) || "Casa Lote";
  const name = `Panel ${brand}`;
  return {
    name,
    short_name: name.length > 12 ? "Panel" : name,
    description: `Pedidos, piezas y proveedores de ${brand}.`,
    lang: "es",
    start_url: "/admin",
    scope: ADMIN_SCOPE,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#000000",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
