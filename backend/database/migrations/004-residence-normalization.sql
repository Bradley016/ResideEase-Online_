BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS residence_id INT REFERENCES properties(id) ON DELETE SET NULL;

UPDATE users u
SET residence_id=r.property_id
FROM rooms r
WHERE u.room_id=r.id AND u.residence_id IS NULL;

UPDATE properties p
SET room_count=GREATEST(
  p.room_count,
  (SELECT count(*)::int FROM rooms r WHERE r.property_id=p.id)
);

DO $$
DECLARE
  duplicate_group RECORD;
  canonical_capacity INT;
  canonical_room_count INT;
BEGIN
  FOR duplicate_group IN
    SELECT lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g')) AS normalized_name,
           min(id) AS canonical_id,
           array_agg(id) AS property_ids
    FROM properties
    GROUP BY lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g'))
    HAVING count(*) > 1
  LOOP
    IF EXISTS (
      SELECT 1
      FROM rooms first_room
      JOIN rooms duplicate_room
        ON duplicate_room.room_number=first_room.room_number
       AND duplicate_room.property_id>first_room.property_id
      WHERE first_room.property_id=ANY(duplicate_group.property_ids)
        AND duplicate_room.property_id=ANY(duplicate_group.property_ids)
    ) THEN
      RAISE EXCEPTION 'Cannot merge duplicate residence "%" because it contains duplicate room numbers; resolve room allocations first',
        duplicate_group.normalized_name;
    END IF;

    IF (
      SELECT count(*)
      FROM users
      WHERE role='maintenance'
        AND maintenance_property_id=ANY(duplicate_group.property_ids)
    ) > 1 THEN
      RAISE EXCEPTION 'Cannot merge duplicate residence "%" because multiple maintenance accounts are assigned; resolve assignments first',
        duplicate_group.normalized_name;
    END IF;

    SELECT max(room_count) INTO canonical_capacity
    FROM properties
    WHERE id=ANY(duplicate_group.property_ids);

    UPDATE rooms
    SET property_id=duplicate_group.canonical_id
    WHERE property_id=ANY(duplicate_group.property_ids)
      AND property_id<>duplicate_group.canonical_id;

    UPDATE users
    SET maintenance_property_id=duplicate_group.canonical_id
    WHERE maintenance_property_id=ANY(duplicate_group.property_ids)
      AND maintenance_property_id<>duplicate_group.canonical_id;

    UPDATE users
    SET residence_id=duplicate_group.canonical_id
    WHERE residence_id=ANY(duplicate_group.property_ids)
      AND residence_id<>duplicate_group.canonical_id;

    SELECT count(*)::int INTO canonical_room_count
    FROM rooms
    WHERE property_id=duplicate_group.canonical_id;

    UPDATE properties
    SET room_count=GREATEST(canonical_capacity,canonical_room_count)
    WHERE id=duplicate_group.canonical_id;

    DELETE FROM properties
    WHERE id=ANY(duplicate_group.property_ids)
      AND id<>duplicate_group.canonical_id;
  END LOOP;
END
$$;

UPDATE properties
SET name='BOTLOGILE'
WHERE lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g'))='botlogile'
  AND name<>'BOTLOGILE';

CREATE UNIQUE INDEX IF NOT EXISTS properties_name_normalized_unique
  ON properties(lower(regexp_replace(trim(name), '[[:space:]]+', ' ', 'g')));

COMMIT;
