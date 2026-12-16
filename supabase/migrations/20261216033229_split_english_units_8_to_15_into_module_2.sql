-- Move the existing Units 8–15 to Module 2 when the course catalog
-- has already been seeded. Clean local CI databases intentionally contain
-- schema only; they must not require production content rows to migrate.

DO $$
DECLARE
  v_course uuid;
  v_module_one uuid;
  v_module_two uuid;
  v_moved_ids uuid[];
  v_moved integer;
BEGIN
  SELECT id INTO v_course
  FROM public.courses
  WHERE name = 'Ingles'
  ORDER BY id
  LIMIT 1;

  IF v_course IS NULL THEN
    RAISE NOTICE 'Skipping Unit 8–15 move: course Ingles has not been seeded.';
    RETURN;
  END IF;

  SELECT id INTO v_module_one
  FROM public.modules
  WHERE course_id = v_course
    AND position = 1
    AND archived_at IS NULL;

  SELECT id INTO v_module_two
  FROM public.modules
  WHERE course_id = v_course
    AND position = 2
    AND archived_at IS NULL;

  IF v_module_one IS NULL OR v_module_two IS NULL THEN
    RAISE NOTICE 'Skipping Unit 8–15 move: both English modules are not present in this database.';
    RETURN;
  END IF;

  SELECT array_agg(id ORDER BY position)
    INTO v_moved_ids
  FROM public.activities
  WHERE module_id = v_module_one
    AND position BETWEEN 8 AND 15;

  IF coalesce(cardinality(v_moved_ids), 0) = 0 THEN
    RAISE NOTICE 'Skipping Unit 8–15 move: no seeded activities were found.';
    RETURN;
  END IF;

  IF cardinality(v_moved_ids) <> 8 THEN
    RAISE EXCEPTION 'Expected exactly 8 activities (Units 8–15), found %.',
      cardinality(v_moved_ids);
  END IF;

  UPDATE public.activities
  SET module_id = v_module_two,
      position = position - 7
  WHERE id = ANY(v_moved_ids);

  GET DIAGNOSTICS v_moved = ROW_COUNT;

  IF v_moved <> 8 THEN
    RAISE EXCEPTION 'Expected to move exactly 8 activities (Units 8–15), moved %.', v_moved;
  END IF;

  -- Keep activity-level class grants aligned with the new module owner.
  UPDATE public.activity_releases
  SET module_id = v_module_two
  WHERE activity_id = ANY(v_moved_ids);

  -- Move only batches whose complete contents belong to Units 8–15.
  UPDATE public.activity_release_batches AS b
  SET module_id = v_module_two
  WHERE EXISTS (
    SELECT 1
    FROM public.activity_release_batch_items AS bi
    WHERE bi.batch_id = b.id
      AND bi.activity_id = ANY(v_moved_ids)
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.activity_release_batch_items AS bi
    WHERE bi.batch_id = b.id
      AND NOT (bi.activity_id = ANY(v_moved_ids))
  );
END
$$;
