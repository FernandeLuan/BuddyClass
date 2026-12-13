-- Align the seeded demo activities with the standalone open-ended English exercise model.
-- Every student-facing prompt asks for a written English response; teacher references stay private.

update public.activity_items
set prompt = case id
  when 'd3310000-0000-4000-8000-000000000001' then 'Introduce yourself in English. Include your name and where you are from.'
  when 'd3310000-0000-4000-8000-000000000002' then 'Write a polite morning greeting and ask how the other person is.'
  when 'd3310000-0000-4000-8000-000000000003' then 'Write a short answer to “How are you?” and ask the question back.'
  when 'd3310000-0000-4000-8000-000000000004' then 'Describe what time you wake up using a complete sentence.'
  when 'd3310000-0000-4000-8000-000000000005' then 'Say what you have for breakfast and where you have it.'
  when 'd3310000-0000-4000-8000-000000000006' then 'Write one sentence about something you usually do after work.'
  when 'd3310000-0000-4000-8000-000000000007' then 'You are at the airport. Tell a staff member that you have a reservation.'
  when 'd3310000-0000-4000-8000-000000000008' then 'What document do you show before boarding a flight? Answer in a complete sentence.'
  when 'd3310000-0000-4000-8000-000000000009' then 'Ask an airport employee where your departure gate is.'
  when 'd3310000-0000-4000-8000-000000000010' then 'You arrive at the hotel. Ask politely to check in.'
  when 'd3310000-0000-4000-8000-000000000011' then 'What do you use to open your hotel room door? Answer in a complete sentence.'
  when 'd3310000-0000-4000-8000-000000000012' then 'Ask the hotel receptionist what time breakfast is served.'
  when 'd3310000-0000-4000-8000-000000000013' then 'Introduce yourself to a new classmate and say that it is nice to meet them.'
  when 'd3310000-0000-4000-8000-000000000014' then 'Ask a new person what they do for a living.'
  when 'd3310000-0000-4000-8000-000000000015' then 'Write one sentence using the English word for a person who works with you.'
  when 'd3310000-0000-4000-8000-000000000016' then 'Write the number 35 in English words.'
  when 'd3310000-0000-4000-8000-000000000017' then 'Say a fictional phone number in English using a complete sentence.'
  when 'd3310000-0000-4000-8000-000000000018' then 'Ask someone how to spell their last name.'
  else prompt
end
where id between
  'd3310000-0000-4000-8000-000000000001'::uuid
  and 'd3310000-0000-4000-8000-000000000018'::uuid;

update public.activity_item_keys
set expected_answer = case activity_item_id
  when 'd3310000-0000-4000-8000-000000000001' then 'Hi, my name is Ana. I am from Brazil.'
  when 'd3310000-0000-4000-8000-000000000002' then 'Good morning! How are you?'
  when 'd3310000-0000-4000-8000-000000000003' then 'I am fine, thank you. How about you?'
  when 'd3310000-0000-4000-8000-000000000004' then 'I wake up at seven.'
  when 'd3310000-0000-4000-8000-000000000005' then 'I have breakfast at home.'
  when 'd3310000-0000-4000-8000-000000000006' then 'I usually go to the gym after work.'
  when 'd3310000-0000-4000-8000-000000000007' then 'I have a reservation.'
  when 'd3310000-0000-4000-8000-000000000008' then 'I show my boarding pass.'
  when 'd3310000-0000-4000-8000-000000000009' then 'Where is gate twelve?'
  when 'd3310000-0000-4000-8000-000000000010' then 'I would like to check in, please.'
  when 'd3310000-0000-4000-8000-000000000011' then 'I use a key card.'
  when 'd3310000-0000-4000-8000-000000000012' then 'What time is breakfast?'
  when 'd3310000-0000-4000-8000-000000000013' then 'Hi, my name is Marina. Nice to meet you.'
  when 'd3310000-0000-4000-8000-000000000014' then 'What do you do?'
  when 'd3310000-0000-4000-8000-000000000015' then 'My colleagues are friendly.'
  when 'd3310000-0000-4000-8000-000000000016' then 'Thirty-five.'
  when 'd3310000-0000-4000-8000-000000000017' then 'My phone number is five five five, zero one zero one.'
  when 'd3310000-0000-4000-8000-000000000018' then 'How do you spell your last name?'
  else expected_answer
end
where activity_item_id between
  'd3310000-0000-4000-8000-000000000001'::uuid
  and 'd3310000-0000-4000-8000-000000000018'::uuid;

-- Demo responses now demonstrate English answers instead of Portuguese translations.
update public.student_responses
set response_text = case id
  when 'd3400000-0000-4000-8000-000000000001' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000001','Hi, my name is Ana. I am from Brazil.',
    'd3310000-0000-4000-8000-000000000002','Good morning! How are you?',
    'd3310000-0000-4000-8000-000000000003','I am fine, thank you. How about you?'
  )::text
  when 'd3400000-0000-4000-8000-000000000002' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000001','Hello, my name is Bruno.',
    'd3310000-0000-4000-8000-000000000002','Good morning.',
    'd3310000-0000-4000-8000-000000000003','I am good, thanks.'
  )::text
  when 'd3400000-0000-4000-8000-000000000003' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000004','I wake up at seven.',
    'd3310000-0000-4000-8000-000000000005','I have breakfast at home.',
    'd3310000-0000-4000-8000-000000000006','I usually go for a walk after work.'
  )::text
  when 'd3400000-0000-4000-8000-000000000004' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000016','Thirty-five.',
    'd3310000-0000-4000-8000-000000000017','My phone number is five five five, zero one zero nine.',
    'd3310000-0000-4000-8000-000000000018','How do you spell your last name?'
  )::text
  when 'd3400000-0000-4000-8000-000000000005' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000007','I have a reservation.',
    'd3310000-0000-4000-8000-000000000008','I show my boarding pass.',
    'd3310000-0000-4000-8000-000000000009','Where is gate twelve?'
  )::text
  when 'd3400000-0000-4000-8000-000000000006' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000010','I want to check in, please.',
    'd3310000-0000-4000-8000-000000000011','I use a key card.',
    'd3310000-0000-4000-8000-000000000012','What time is breakfast?'
  )::text
  when 'd3400000-0000-4000-8000-000000000007' then jsonb_build_object(
    'd3310000-0000-4000-8000-000000000013','Hi, I am Marina. Nice to meet you.',
    'd3310000-0000-4000-8000-000000000014','What do you do?',
    'd3310000-0000-4000-8000-000000000015','Colleague.'
  )::text
  else response_text
end
where id between
  'd3400000-0000-4000-8000-000000000001'::uuid
  and 'd3400000-0000-4000-8000-000000000007'::uuid;

update public.evaluation_attempts
set feedback = case id
  when 'd3410000-0000-4000-8000-000000000001' then 'Very good introduction! Your greeting is natural. In the next attempt, try adding a follow-up question to keep the conversation going.'
  when 'd3410000-0000-4000-8000-000000000002' then 'Excellent work. Your answers are clear and complete. Keep practicing number pronunciation.'
  when 'd3410000-0000-4000-8000-000000000003' then 'Good attempt. “I would like to check in, please” sounds more polite and natural at a hotel reception. Review the expression and try again.'
  else feedback
end
where id between
  'd3410000-0000-4000-8000-000000000001'::uuid
  and 'd3410000-0000-4000-8000-000000000003'::uuid;
