BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS login_number TEXT;

UPDATE users
SET login_number = CASE
  WHEN role = 'admin' THEN 'ADM-' || lpad(id::text, greatest(6, length(id::text)), '0')
  WHEN role = 'maintenance' THEN 'STAFF-' || lpad(id::text, greatest(6, length(id::text)), '0')
END
WHERE role IN ('admin','maintenance')
  AND login_number IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_login_number_unique
  ON users(login_number);

COMMIT;
