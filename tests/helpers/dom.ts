// Registra un DOM (happy-dom) como global. Importar el primero en los tests de componentes (*.test.tsx).
// Cada archivo de test corre en su propio proceso con node:test, así que no afecta a los demás tests.
import { GlobalRegistrator } from "@happy-dom/global-registrator";

if (typeof document === "undefined") {
  GlobalRegistrator.register({ url: "https://tienda.test/", width: 1024, height: 768 });
}
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
