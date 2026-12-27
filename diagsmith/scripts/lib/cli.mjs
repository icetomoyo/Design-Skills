// Diagsmith - shared CLI helpers. Zero dependencies.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCRIPTS_DIR = path.dirname(HERE);
export const SKILL_ROOT = path.dirname(SCRIPTS_DIR);

export function runMain(main, name) {
  main().then((c) => process.exit(c || 0)).catch((e) => {
    console.error((name || 'diagsmith') + ': ' + ((e && e.message) || e));
    process.exit(2);
  });
}
