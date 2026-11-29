import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Read the test server's settings from server/.env.test so the tests and the API share one source.
const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../server/.env.test');
const env = Object.fromEntries(
  fs.readFileSync(file, 'utf8').split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]),
);

export const DATABASE_URL = env.DATABASE_URL;
export const JWT_SECRET = env.JWT_SECRET;
export const API = `http://localhost:${env.PORT}/api`;
