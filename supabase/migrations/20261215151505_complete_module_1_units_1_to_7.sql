-- Complete Module 1 Units 1-7 to the agreed ten-question standard.
-- Existing activity items and student attempts are preserved. Newly added items
-- are detected as unanswered by StudentAreaPage and can be submitted on the next attempt.

begin;

do $$
declare
  v_payload jsonb := $payload$
  [
    {
      "title":"Unit 1 — Practice: Food & Drinks",
      "questions":[
        {"prompt":"Complete: I _____ a glass of milk every morning.","context":"Use the verb for drinking.","answer_type":"fill_blank","answer_options":{},"expected_answer":"drink","notes":"Accept the verb drink."},
        {"prompt":"Choose the sentence that is grammatically correct.","context":"Review food and drinks with the Simple Present.","answer_type":"multiple_choice","answer_options":{"choices":["I eat eggs for breakfast.","I drink eggs for breakfast.","I eats eggs for breakfast."]},"expected_answer":"I eat eggs for breakfast.","notes":"Only the first sentence is correct."}
      ]
    },
    {
      "title":"Unit 2 — Practice: Food Preferences and Everyday Consumption",
      "questions":[
        {"prompt":"Complete: I _____ like soda. I prefer juice.","context":"Use the negative form with I.","answer_type":"fill_blank","answer_options":{},"expected_answer":"don't","notes":"The contraction don't is expected."},
        {"prompt":"What do you like to drink?","context":"Answer in English using: I like to drink...","answer_type":"written","answer_options":{},"expected_answer":"I like to drink cold apple juice.","notes":"Personal answer. Accept any grammatically correct drink from the unit vocabulary."}
      ]
    },
    {
      "title":"Unit 3 — Practice: Food, Pets and Homes",
      "questions":[
        {"prompt":"Choose the correct sentence.","context":"Pay attention to the article before a word that begins with a vowel sound.","answer_type":"multiple_choice","answer_options":{"choices":["I have an old house.","I have a old house.","I has an old house."]},"expected_answer":"I have an old house.","notes":"The correct article is an, and the verb agrees with I."},
        {"prompt":"Translate into Portuguese: I prefer a black cat.","context":"Use the vocabulary from Unit 3.","answer_type":"written","answer_options":{},"expected_answer":"Eu prefiro um gato preto.","notes":"Accept equivalent natural translations preserving the meaning."}
      ]
    },
    {
      "title":"Unit 4 — Practice: Drinks, Food and Things",
      "questions":[
        {"prompt":"Complete: I love coffee, but I _____ tea.","context":"Use the opposite of love from the unit vocabulary.","answer_type":"fill_blank","answer_options":{},"expected_answer":"hate","notes":"The expected verb is hate."},
        {"prompt":"In the sentence 'I like coffee too', what does 'too' mean?","context":"Choose the closest meaning.","answer_type":"multiple_choice","answer_options":{"choices":["Also","Never","Before"]},"expected_answer":"Also","notes":"Too means also in this sentence."}
      ]
    },
    {
      "title":"Unit 5 — Practice: Shopping, Snacks and Wants",
      "questions":[
        {"prompt":"Complete: I want to _____ a new phone.","context":"Use the verb that means comprar.","answer_type":"fill_blank","answer_options":{},"expected_answer":"buy","notes":"The expected verb is buy."},
        {"prompt":"Which do you prefer: pineapple ice cream or banana cake?","context":"Answer in English using: I prefer...","answer_type":"written","answer_options":{},"expected_answer":"I prefer pineapple ice cream.","notes":"Personal answer. Accept either option with the correct I prefer... structure."}
      ]
    },
    {
      "title":"Unit 6 — Practice: Meals and Meal Times",
      "questions":[
        {"prompt":"Complete: I have _____ at 7 p.m.","context":"Use the meal usually eaten in the evening.","answer_type":"fill_blank","answer_options":{},"expected_answer":"dinner","notes":"The expected meal is dinner."},
        {"prompt":"What do you have for breakfast?","context":"Answer in English using: I have... for breakfast.","answer_type":"written","answer_options":{},"expected_answer":"I have eggs and toast for breakfast.","notes":"Personal answer. Accept any suitable breakfast food with a correct sentence."}
      ]
    },
    {
      "title":"Unit 7 — Practice: Places, Transport and Days of the Week",
      "questions":[
        {"prompt":"Which day comes after Friday?","context":"Choose the correct day of the week.","answer_type":"multiple_choice","answer_options":{"choices":["Thursday","Saturday","Sunday"]},"expected_answer":"Saturday","notes":"Saturday comes after Friday."}
      ]
    }
  ]$payload$::jsonb;
  v_activity jsonb;
  v_question jsonb;
  v_activity_id uuid;
  v_position integer;
  v_existing_count integer;
  v_item_id uuid;
begin
  for v_activity in select value from jsonb_array_elements(v_payload)
  loop
    select a.id into v_activity_id
    from public.activities a
    join public.modules m on m.id=a.module_id
    join public.courses c on c.id=m.course_id
    where c.name='Ingles'
      and m.title='Modulo 1'
      and m.archived_at is null
      and a.title=v_activity->>'title'
    limit 1;

    -- The application schema can be migrated without pedagogical content.
    -- Skip absent units in clean/ephemeral environments; production content is
    -- populated by the matching operations seed.
    if v_activity_id is null then
      continue;
    end if;

    select count(*)::integer into v_existing_count
    from public.activity_items
    where activity_id=v_activity_id;

    if v_existing_count = 10 then
      continue;
    end if;

    if v_existing_count + jsonb_array_length(v_activity->'questions') <> 10 then
      raise exception 'Unexpected question count for %: current %, adding % would not produce 10',
        v_activity->>'title',v_existing_count,jsonb_array_length(v_activity->'questions');
    end if;

    v_position:=v_existing_count;
    for v_question in select value from jsonb_array_elements(v_activity->'questions')
    loop
      v_position:=v_position+1;
      insert into public.activity_items(
        activity_id,prompt,context,position,answer_type,answer_options
      )
      values(
        v_activity_id,
        trim(v_question->>'prompt'),
        nullif(trim(coalesce(v_question->>'context','')),''),
        v_position,
        coalesce(v_question->>'answer_type','written'),
        coalesce(v_question->'answer_options','{}'::jsonb)
      )
      returning id into v_item_id;

      insert into public.activity_item_keys(activity_item_id,expected_answer,notes,alternate_answers)
      values(
        v_item_id,
        v_question->>'expected_answer',
        nullif(trim(coalesce(v_question->>'notes','')),''),
        '[]'::jsonb
      );
    end loop;
  end loop;
end;
$$;

commit;
