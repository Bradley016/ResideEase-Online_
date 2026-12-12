BEGIN;

ALTER TABLE properties
  ADD COLUMN IF NOT EXISTS room_count INT NOT NULL DEFAULT 0 CHECK (room_count >= 0);

UPDATE properties p
SET room_count = (
  SELECT count(*)::int FROM rooms r WHERE r.property_id = p.id
)
WHERE room_count = 0;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS roster_verified BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE users
SET roster_verified = TRUE
WHERE role = 'student' AND room_id IS NOT NULL AND roster_verified = FALSE;

CREATE TABLE IF NOT EXISTS student_roster (
  student_number TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  room_id INT NOT NULL UNIQUE REFERENCES rooms(id) ON DELETE CASCADE,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

SELECT setval(
  pg_get_serial_sequence('properties','id'),
  COALESCE((SELECT MAX(id) FROM properties),1),
  EXISTS(SELECT 1 FROM properties)
);

INSERT INTO properties (name,room_count)
SELECT 'BOTLOGILE',116
WHERE NOT EXISTS (
  SELECT 1 FROM properties
  WHERE lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g'))='botlogile'
);

UPDATE properties
SET room_count=116
WHERE id=(
  SELECT id FROM properties
  WHERE lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g'))='botlogile'
  ORDER BY id
  LIMIT 1
);

COMMIT;
