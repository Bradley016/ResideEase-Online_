BEGIN;

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS room_count INT NOT NULL DEFAULT 0 CHECK (room_count >= 0);

UPDATE properties p
SET room_count = (
  SELECT count(*)::int FROM rooms r WHERE r.property_id = p.id
)
WHERE room_count = 0;

CREATE TABLE IF NOT EXISTS student_roster (
  student_number TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  room_id INT NOT NULL UNIQUE REFERENCES rooms(id) ON DELETE CASCADE,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMIT;
