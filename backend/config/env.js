import { config } from 'dotenv';
config();

export const {
  PORT = 5500,
  DATABASE_URL,
  JWT_SECRET,
  JWT_EXPIRES_IN = '7d',
  CLIENT_ORIGIN = 'http://localhost:5173',
} = process.env;

if (!DATABASE_URL || !JWT_SECRET) {
  throw new Error('DATABASE_URL and JWT_SECRET must be set in .env');
}
