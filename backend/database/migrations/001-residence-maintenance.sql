BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS maintenance_property_id INT REFERENCES properties(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS one_maintainer_per_residence ON users(maintenance_property_id) WHERE role = 'maintenance' AND maintenance_property_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notifications_user_created ON notifications(user_id, created_at DESC, id DESC);
COMMIT;
