// Lanza todos los tests/*.test.ts con node:test + tsx, igual en Windows y Linux.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = readdirSync(join(root, "tests"))
  .filter((name) => (name.endsWith(".test.ts") || name.endsWith(".test.tsx")))
  .sort()
  .map((name) => `tests/${name}`);

const coverage = process.argv.includes("--coverage");
const args = ["--import", "tsx", "--test"];
if (coverage) {
  args.push(
    "--experimental-test-coverage",
    "--test-coverage-include=src/domain/**",
    "--test-coverage-include=src/infrastructure/**",
    "--test-coverage-exclude=src/infrastructure/supabase/supabase-client.ts",
    "--test-coverage-lines=90",
    "--test-coverage-functions=85",
    "--test-coverage-branches=80",
  );
}
args.push(...files);

const result = spawnSync(process.execPath, args, {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, TSX_TSCONFIG_PATH: "tsconfig.tests.json" },
});
process.exit(result.status ?? 1);
