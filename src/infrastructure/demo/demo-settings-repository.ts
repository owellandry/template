import type { SettingsRepository } from "@/application/ports/settings-repository";
import { shippingConfigProblem } from "@/domain/shipping/shipping";
import type { DemoStore } from "./demo-store";

export function createDemoSettingsRepository(store: DemoStore): SettingsRepository {
  return {
    async load() {
      return structuredClone(store.read().settings);
    },
    async save(next) {
      const problem = shippingConfigProblem(next.shipping);
      if (problem) throw new Error(problem);
      const db = store.read();
      db.settings = structuredClone(next);
      store.write(db);
    },
    async syncSale() {
      // En la demo, moneda y pagos los lee el dominio de la configuración instalada.
    },
  };
}
