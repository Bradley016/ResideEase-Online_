import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from '../database/pool.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(path.join(dir, '../database/schema.sql'), 'utf8');
const rosterMigration = readFileSync(path.join(dir, '../database/migrations/002-student-roster.sql'), 'utf8');

try {
  await pool.query(sql);
  await pool.query(rosterMigration);
  console.log('Schema and student roster migration applied.');
} catch (err) {
  console.error('Failed to apply schema:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
