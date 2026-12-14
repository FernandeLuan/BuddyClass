-- One-time content import for Book 01 Module 1. Unit 1 is copied into a new draft,
-- and Units 2-7 are created as unpublished drafts. No existing published activity
-- or student response is changed.
do $$
declare
  v_module_id uuid;
  v_activity jsonb;
  v_question jsonb;
  v_activity_id uuid;
  v_activity_position integer;
  v_question_position integer;
  v_item_id uuid;
  v_payload jsonb := $payload$[{"title":"Unit 1 — Practice: Food & Drinks (new version)","instructions":"Revisão de vocabulário de comidas e bebidas, Simple Present com do e eat/drink, e diálogo de pedido em um café. Esta é uma nova versão de rascunho; a atividade Unit 1 que já possui resposta do aluno permanece intacta.","questions":[{"prompt":"Classify each item as Food or Drink.","context":"Match the items in Column A with the correct category in Column B.","answer_type":"matching","answer_options":{"left_items":["Scrambled eggs","Bread and butter","Chicken sandwich","Chocolate truffle","A cup of coffee","A glass of milk","Iced tea","Cold apple juice"],"right_items":["Food","Drink"]},"expected_answer":"{\"Scrambled eggs\":\"Food\",\"Bread and butter\":\"Food\",\"Chicken sandwich\":\"Food\",\"Chocolate truffle\":\"Food\",\"A cup of coffee\":\"Drink\",\"A glass of milk\":\"Drink\",\"Iced tea\":\"Drink\",\"Cold apple juice\":\"Drink\"}"},{"prompt":"A cup of coffee, please.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Uma xícara de café, por favor."},{"prompt":"Do you _____ eggs?","context":"Complete with the verb used for eating eggs.","answer_type":"fill_blank","expected_answer":"eat"},{"prompt":"Which of these is a drink?","context":"Choose the correct answer.","answer_type":"multiple_choice","answer_options":{"choices":["Bacon","Apple pie","Iced tea","Ham and cheese"]},"expected_answer":"Iced tea"},{"prompt":"Do you drink coffee?","context":"Answer in English using Yes, I do or No, I don't.","answer_type":"written","expected_answer":"Yes, I drink coffee.","alternate_answers":["No, I don't drink coffee."],"notes":"Resposta pessoal; aceite uma resposta afirmativa ou negativa gramaticalmente correta."},{"prompt":"Do you eat bacon and eggs?","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Você come bacon e ovos?"},{"prompt":"A: A cup of hot coffee, please. B: _____.","context":"Choose the reply from the café dialogue.","answer_type":"multiple_choice","answer_options":{"choices":["Here you are.","Good night.","How do you go home?"]},"expected_answer":"Here you are."},{"prompt":"How many states are there in the USA?","context":"Answer using the Unit 1 reading.","answer_type":"written","expected_answer":"There are 50 states."}]},{"title":"Unit 2 — Practice: Food Preferences and Everyday Consumption","instructions":"Revise as estruturas de likes, dislikes e hábitos diários. Leia a orientação em cada questão e responda usando frases completas quando solicitado.","questions":[{"prompt":"Do you drink soda every day?","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Você bebe refrigerante todos os dias?","notes":"Aceite pequenas variações de tradução que preservem o sentido."},{"prompt":"I drink soda every day.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Eu bebo refrigerante todos os dias."},{"prompt":"A ham sandwich, please.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Um sanduíche de presunto, por favor."},{"prompt":"Complete: Do you like _____ cookies?","context":"Use the food vocabulary from this unit.","answer_type":"fill_blank","expected_answer":"strawberry"},{"prompt":"Which option is a drink?","context":"Choose the correct answer.","answer_type":"multiple_choice","answer_options":{"choices":["Chicken omelet","Cold apple juice","Strawberry cookies"]},"expected_answer":"Cold apple juice"},{"prompt":"Do you like to eat cheese omelet?","context":"Answer in English using Yes, I do / No, I don't.","answer_type":"written","expected_answer":"Yes, I like to eat cheese omelet.","alternate_answers":["No, I don't like to eat cheese omelet.","Yes, I do.","No, I don't."],"notes":"Resposta pessoal. Aceite uma resposta afirmativa ou negativa gramaticalmente correta."},{"prompt":"The capital of Alabama is _____.","context":"Complete using the reading in Unit 2.","answer_type":"fill_blank","expected_answer":"Montgomery"},{"prompt":"Name one of the ten largest cities in Alabama.","context":"Answer in English. Use one city from the reading.","answer_type":"written","expected_answer":"Birmingham.","alternate_answers":["Montgomery.","Mobile.","Huntsville.","Tuscaloosa.","Hoover.","Dothan.","Decatur.","Auburn.","Gadsden."],"notes":"Aceite qualquer uma das cidades listadas no material."}]},{"title":"Unit 3 — Practice: Food, Pets and Homes","instructions":"Revise o vocabulário de alimentos, animais e moradia. Pratique have, prefer, like e o uso de a/an.","questions":[{"prompt":"Match each English word to its Portuguese translation.","context":"Associate the words in Column A with the correct meaning in Column B.","answer_type":"matching","answer_options":{"left_items":["White rice","Black cat","Fried chicken","Orange soda","Old house"],"right_items":["Arroz branco","Gato preto","Frango frito","Refrigerante de laranja","Casa velha"]},"expected_answer":"{\"White rice\":\"Arroz branco\",\"Black cat\":\"Gato preto\",\"Fried chicken\":\"Frango frito\",\"Orange soda\":\"Refrigerante de laranja\",\"Old house\":\"Casa velha\"}"},{"prompt":"Choose the correct article: _____ apartment.","context":"Choose A or An.","answer_type":"multiple_choice","answer_options":{"choices":["A","An"]},"expected_answer":"An"},{"prompt":"Complete: Do you _____ a new cat?","context":"Use the verb from the Unit 3 grammar.","answer_type":"fill_blank","expected_answer":"have"},{"prompt":"I prefer my black dog.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Eu prefiro meu cachorro preto."},{"prompt":"Do you have an old dog?","context":"Answer in English using a complete Yes or No sentence.","answer_type":"written","expected_answer":"Yes, I have an old dog.","alternate_answers":["No, I don't have an old dog."],"notes":"Resposta pessoal. Aceite a alternativa afirmativa ou negativa."},{"prompt":"Complete: I don't like your _____ house.","context":"Use the adjective from the Unit 3 word bank.","answer_type":"fill_blank","expected_answer":"old"},{"prompt":"Choose the sentence written correctly.","context":"Pay attention to A and An.","answer_type":"multiple_choice","answer_options":{"choices":["A apartment","An apartment","An house"]},"expected_answer":"An apartment"},{"prompt":"The capital of Alaska is _____.","context":"Complete using the reading in Unit 3.","answer_type":"fill_blank","expected_answer":"Juneau"}]},{"title":"Unit 4 — Practice: Drinks, Food and Things","instructions":"Revise as palavras de drinks, food e things. Pratique but, too, have, love e hate.","questions":[{"prompt":"Classify each word as a Drink, Food or Thing.","context":"Match the words in Column A with the correct category in Column B.","answer_type":"matching","answer_options":{"left_items":["Water","Coffee","Sandwich","Ham and cheese","House","Book"],"right_items":["Drink","Food","Thing"]},"expected_answer":"{\"Water\":\"Drink\",\"Coffee\":\"Drink\",\"Sandwich\":\"Food\",\"Ham and cheese\":\"Food\",\"House\":\"Thing\",\"Book\":\"Thing\"}"},{"prompt":"Complete: I don't have a car, _____ I have a bicycle.","context":"Choose the linking word that contrasts two ideas.","answer_type":"fill_blank","expected_answer":"but"},{"prompt":"Complete: I love ham, but I _____ cheese.","context":"Use the opposite of love from the Unit 4 example.","answer_type":"fill_blank","expected_answer":"hate"},{"prompt":"I drink ten bottles of water every day.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Eu bebo dez garrafas de água todos os dias."},{"prompt":"What does 'too' mean in the sentence 'I like beer too'?","context":"Choose the closest meaning in this sentence.","answer_type":"multiple_choice","answer_options":{"choices":["Also","Never","Before"]},"expected_answer":"Also"},{"prompt":"Write one sentence using 'I love' and a food from the word bank.","context":"Answer in English. Example: I love ham and cheese.","answer_type":"written","expected_answer":"I love ham and cheese.","notes":"Resposta aberta. Aceite qualquer frase correta com I love e um alimento do material."},{"prompt":"Do you prefer to drink wine or beer?","context":"Answer in English using 'I prefer to drink...'.","answer_type":"written","expected_answer":"I prefer to drink wine.","alternate_answers":["I prefer to drink beer."],"notes":"Resposta pessoal. Aceite uma das opções, com estrutura correta."},{"prompt":"The capital of Arizona is _____.","context":"Complete using the reading in Unit 4.","answer_type":"fill_blank","expected_answer":"Phoenix"}]},{"title":"Unit 5 — Practice: Shopping, Snacks and Wants","instructions":"Revise o vocabulário de snacks, desserts, gadgets e objetos. Pratique want, buy, sell e a diferença entre What e Which.","questions":[{"prompt":"Match each English expression to its Portuguese translation.","context":"Associate the items in Column A with Column B.","answer_type":"matching","answer_options":{"left_items":["Pineapple ice cream","Tomato juice","Banana cake","Chicken soup","New sound system","Golden watch"],"right_items":["Sorvete de abacaxi","Suco de tomate","Bolo de banana","Sopa de frango","Novo sistema de som","Relógio dourado"]},"expected_answer":"{\"Pineapple ice cream\":\"Sorvete de abacaxi\",\"Tomato juice\":\"Suco de tomate\",\"Banana cake\":\"Bolo de banana\",\"Chicken soup\":\"Sopa de frango\",\"New sound system\":\"Novo sistema de som\",\"Golden watch\":\"Relógio dourado\"}"},{"prompt":"_____ do you prefer: jam or jelly?","context":"Choose the question word when selecting between two options.","answer_type":"multiple_choice","answer_options":{"choices":["What","Which"]},"expected_answer":"Which"},{"prompt":"Complete: Do you want to _____ my cell phone?","context":"Use the verb from the Unit 5 word bank.","answer_type":"fill_blank","expected_answer":"buy"},{"prompt":"I don't want to eat soup in the afternoon.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Eu não quero comer sopa à tarde."},{"prompt":"What do you want to buy?","context":"Answer in English using 'I want to buy...'.","answer_type":"written","expected_answer":"I want to buy popcorn and soda.","notes":"Resposta aberta. Aceite qualquer objeto ou alimento com a estrutura I want to buy."},{"prompt":"Complete: Do you want to _____ your old computer?","context":"Use the verb that means vender.","answer_type":"fill_blank","expected_answer":"sell"},{"prompt":"Choose the correct meaning of 'What do you want to buy?'","context":"Choose the best translation.","answer_type":"multiple_choice","answer_options":{"choices":["O que você quer comprar?","Qual dos dois você prefere?","Você vende computadores?"]},"expected_answer":"O que você quer comprar?"},{"prompt":"The capital of Arkansas is _____.","context":"Complete using the reading in Unit 5.","answer_type":"fill_blank","expected_answer":"Little Rock"}]},{"title":"Unit 6 — Practice: Meals and Meal Times","instructions":"Revise os verbos e as estruturas usadas para falar sobre breakfast, lunch e dinner. Pratique What e Which e as expressões com for.","questions":[{"prompt":"_____ do you prefer: juice or milk?","context":"Choose the question word when selecting between two options.","answer_type":"multiple_choice","answer_options":{"choices":["What","Which"]},"expected_answer":"Which"},{"prompt":"Complete: I have _____ every morning.","context":"Use the meal expression from Unit 6.","answer_type":"fill_blank","expected_answer":"breakfast"},{"prompt":"Complete: I don't want to eat toast _____ breakfast.","context":"Use the preposition from the Unit 6 example.","answer_type":"fill_blank","expected_answer":"for"},{"prompt":"I love to drink soda for lunch.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Eu adoro beber refrigerante no almoço."},{"prompt":"Do you have lunch at home every day?","context":"Answer in English using a complete Yes or No sentence.","answer_type":"written","expected_answer":"Yes, I have lunch at home every day.","alternate_answers":["No, I don't have lunch at home every day."],"notes":"Resposta pessoal. Aceite a alternativa afirmativa ou negativa."},{"prompt":"What do you eat in the morning?","context":"Answer in English. Use 'I eat...' to describe your breakfast.","answer_type":"written","expected_answer":"I eat eggs and toast in the morning.","notes":"Resposta pessoal. Aceite outros alimentos com uma frase correta."},{"prompt":"The capital of the United States is _____.","context":"Complete using the Unit 6 reading.","answer_type":"fill_blank","expected_answer":"Washington, D.C."},{"prompt":"Where is Washington, D.C. located?","context":"Answer in English using the reading.","answer_type":"written","expected_answer":"It is located between Virginia and Maryland, on the Potomac River.","alternate_answers":["Between Virginia and Maryland, on the Potomac River."]}]},{"title":"Unit 7 — Practice: Places, Transport and Days of the Week","instructions":"Pratique o vocabulário de lugares e meios de transporte, os dias da semana e as perguntas com Where, How e want to go. Esta prática usa o conteúdo de Unit 07 identificado na extração do Book 01.","questions":[{"prompt":"Match each place or vehicle to its Portuguese translation.","context":"Associate the items in Column A with Column B.","answer_type":"matching","answer_options":{"left_items":["Crowded train","Cruise ship","The subway","City bus","Garbage truck","Off-road motorcycle"],"right_items":["Trem lotado","Navio de cruzeiro","O metrô","Ônibus urbano","Caminhão de lixo","Moto off-road"]},"expected_answer":"{\"Crowded train\":\"Trem lotado\",\"Cruise ship\":\"Navio de cruzeiro\",\"The subway\":\"O metrô\",\"City bus\":\"Ônibus urbano\",\"Garbage truck\":\"Caminhão de lixo\",\"Off-road motorcycle\":\"Moto off-road\"}"},{"prompt":"How do you go to the drugstore?","context":"Choose the answer used in the Unit 7 example.","answer_type":"multiple_choice","answer_options":{"choices":["By car","On foot","By cruise ship"]},"expected_answer":"On foot"},{"prompt":"Complete: I prefer to go to the bank _____ car.","context":"Use the transport expression from the Unit 7 example.","answer_type":"fill_blank","expected_answer":"by"},{"prompt":"Complete: I want to go to the _____ with you.","context":"Use the destination from the Unit 7 example.","answer_type":"fill_blank","expected_answer":"mall"},{"prompt":"I prefer to go to the bank by car.","context":"Translate into Portuguese.","answer_type":"written","expected_answer":"Eu prefiro ir ao banco de carro."},{"prompt":"Where do you want to go?","context":"Answer in English using 'I want to go to...'.","answer_type":"written","expected_answer":"I want to go to the mall with you.","notes":"Resposta aberta. Aceite outro destino com a estrutura I want to go to."},{"prompt":"Which question asks about transportation?","context":"Choose the correct question.","answer_type":"multiple_choice","answer_options":{"choices":["Where do you go at night?","How do you go to the bank?","Do you want to go to the beach?"]},"expected_answer":"How do you go to the bank?"},{"prompt":"Complete: How do you go to the city on Friday? — I go there _____ car on Friday.","context":"Use the transport expression from the Unit 7 examples.","answer_type":"fill_blank","expected_answer":"by"},{"prompt":"The capital of California is _____.","context":"Complete using the California notes recorded with Unit 7.","answer_type":"fill_blank","expected_answer":"Sacramento"}]}]$payload$::jsonb;
begin
  select m.id into v_module_id
  from public.modules m
  join public.courses c on c.id=m.course_id
  where m.title='Modulo 1'
    and c.name='Ingles'
    and m.archived_at is null
  order by m.position
  limit 1;

  if v_module_id is null then
    raise exception 'Modulo 1 in course Ingles was not found; no activities were created.';
  end if;

  for v_activity in select value from jsonb_array_elements(v_payload)
  loop
    if exists (
      select 1 from public.activities
      where module_id=v_module_id
        and title=v_activity->>'title'
    ) then
      raise notice 'Skipping existing activity: %', v_activity->>'title';
      continue;
    end if;

    select coalesce(max(position)+1,1) into v_activity_position
    from public.activities
    where module_id=v_module_id;

    insert into public.activities (
      module_id,title,instructions,position,active,due_at
    )
    values (
      v_module_id,
      v_activity->>'title',
      v_activity->>'instructions',
      v_activity_position,
      false,
      null
    )
    returning id into v_activity_id;

    v_question_position := 0;
    for v_question in select value from jsonb_array_elements(v_activity->'questions')
    loop
      v_question_position := v_question_position + 1;
      insert into public.activity_items (
        activity_id,prompt,context,position,answer_type,answer_options
      )
      values (
        v_activity_id,
        trim(v_question->>'prompt'),
        nullif(trim(coalesce(v_question->>'context','')),''),
        v_question_position,
        coalesce(nullif(v_question->>'answer_type',''),'written'),
        coalesce(v_question->'answer_options','{}'::jsonb)
      )
      returning id into v_item_id;

      if nullif(trim(coalesce(v_question->>'expected_answer','')),'') is not null then
        insert into public.activity_item_keys (
          activity_item_id,expected_answer,notes,alternate_answers
        )
        values (
          v_item_id,
          trim(v_question->>'expected_answer'),
          nullif(trim(coalesce(v_question->>'notes','')),''),
          case when jsonb_typeof(v_question->'alternate_answers')='array'
            then v_question->'alternate_answers' else '[]'::jsonb end
        );
      end if;
    end loop;

    raise notice 'Created % with % questions',
      v_activity->>'title',
      jsonb_array_length(v_activity->'questions');
  end loop;
end;
$$;
