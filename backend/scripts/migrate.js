import { readFileSync } from 'node:fs';
import { pool } from '../database/pool.js';
try {
  await pool.query(readFileSync(new URL('../database/migrations/001-residence-maintenance.sql', import.meta.url), 'utf8'));
  await pool.query(readFileSync(new URL('../database/migrations/002-student-roster.sql', import.meta.url), 'utf8'));
  await pool.query(readFileSync(new URL('../database/migrations/003-login-numbers.sql', import.meta.url), 'utf8'));
  await pool.query(readFileSync(new URL('../database/migrations/004-residence-normalization.sql', import.meta.url), 'utf8'));
  console.log('Residence, roster, and login-number migrations applied.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await pool.end(); }
