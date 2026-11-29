import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Recreate eventhub_test with the seed data before every run so results are repeatable.
export default function globalSetup() {
  const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../server');
  execFileSync('node', ['--env-file=.env.test', 'scripts/reset-db.js'], { cwd: server, stdio: 'inherit' });
}
