CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  room_count INT NOT NULL DEFAULT 0 CHECK (room_count >= 0)
);

CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  property_id INT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  room_number TEXT NOT NULL,
  UNIQUE (property_id, room_number)
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  student_number TEXT UNIQUE, -- Added for student identification
  login_number TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'maintenance', 'admin')),
  room_id INT REFERENCES rooms(id) ON DELETE SET NULL,
  maintenance_property_id INT REFERENCES properties(id) ON DELETE SET NULL,
  roster_verified BOOLEAN NOT NULL DEFAULT FALSE,
  residence_id INT REFERENCES properties(id) ON DELETE SET NULL,
    
  -- POPI Act Compliance Fields
  popi_consent BOOLEAN NOT NULL DEFAULT FALSE,
  popi_consent_at TIMESTAMPTZ,
    
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS student_roster (
  student_number TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  room_id INT NOT NULL UNIQUE REFERENCES rooms(id) ON DELETE CASCADE,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low','medium','high','urgent')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','assigned','in_progress','resolved','closed')),
  room_id INT NOT NULL REFERENCES rooms(id),
  created_by INT NOT NULL REFERENCES users(id),
  assigned_to INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ticket_comments (
  id SERIAL PRIMARY KEY,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  user_id INT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_by ON tickets(created_by);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to ON tickets(assigned_to);
CREATE INDEX IF NOT EXISTS idx_comments_ticket ON ticket_comments(ticket_id);
CREATE UNIQUE INDEX IF NOT EXISTS users_login_number_unique ON users(login_number);
CREATE UNIQUE INDEX IF NOT EXISTS one_maintainer_per_residence
  ON users(maintenance_property_id)
  WHERE role = 'maintenance' AND maintenance_property_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS notifications_user_created
  ON notifications(user_id, created_at DESC, id DESC);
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

