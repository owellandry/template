import type { Handler } from "./router";
import { loadInstalled } from "./setup-api";
import { adminManifest } from "../src/domain/pwa/admin-manifest";

/** GET /api/admin-manifest: manifest de la PWA del panel con el nombre de la marca instalada. Sin datos privados. */
export const adminManifestEndpoint: Handler = async (ctx) => {
  let name = "";
  try {
    name = (ctx.env.SETUP_KV ? (await loadInstalled(ctx.env.SETUP_KV))?.brand.name : "") ?? "";
  } catch {
    ctx.log.log("warn", "admin_manifest_brand_failed");
  }
  return new Response(JSON.stringify(adminManifest(name)), {
    headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
};
