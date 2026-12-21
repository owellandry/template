import { restoreDevVars } from "./env";

export default function globalTeardown() {
  restoreDevVars();
}
