DO $$
DECLARE
  v_module_one uuid;
  v_module_two uuid;
  v_moved integer;
BEGIN
  SELECT m.id
    INTO v_module_one
  FROM public.modules AS m
  JOIN public.courses AS c ON c.id = m.course_id
  WHERE c.name = 'Ingles'
    AND m.position = 1
    AND m.archived_at IS NULL;

  SELECT m.id
    INTO v_module_two
  FROM public.modules AS m
  JOIN public.courses AS c ON c.id = m.course_id
  WHERE c.name = 'Ingles'
    AND m.position = 2
    AND m.archived_at IS NULL;

  IF v_module_one IS NULL OR v_module_two IS NULL THEN
    RAISE EXCEPTION 'English modules 1 and 2 must both exist before moving Units 8–15.';
  END IF;

  UPDATE public.activities
  SET module_id = v_module_two,
      position = position - 7
  WHERE module_id = v_module_one
    AND position BETWEEN 8 AND 15;

  GET DIAGNOSTICS v_moved = ROW_COUNT;

  IF v_moved <> 8 THEN
    RAISE EXCEPTION 'Expected to move exactly 8 activities (Units 8–15), moved %.', v_moved;
  END IF;
END
$$;
