-- Buddy Class demo dataset. All learning/commercial objects use [DEMO].
-- Fake Auth identities use the reserved .invalid domain and cannot receive external email.
-- Active demo users can sign in with email/password; Google OAuth is not configured for these accounts.
-- Shared demo password: BuddyClassDemo!2026

do $guard$
begin
  if not exists(select 1 from public.profiles where role='admin') then
    raise exception 'Demo seed requires an existing Buddy Class administrator.';
  end if;
end
$guard$;

with demo_users(id,email,full_name,phone,account_status,entry_days) as (
 values
 ('d3000000-0000-4000-8000-000000000001'::uuid,'ana.demo01@buddyclass.invalid','Ana Beatriz Souza','(00) 00000-0001','active',150),
 ('d3000000-0000-4000-8000-000000000002'::uuid,'bruno.demo02@buddyclass.invalid','Bruno Martins','(00) 00000-0002','active',120),
 ('d3000000-0000-4000-8000-000000000003'::uuid,'camila.demo03@buddyclass.invalid','Camila Oliveira','(00) 00000-0003','active',100),
 ('d3000000-0000-4000-8000-000000000004'::uuid,'diego.demo04@buddyclass.invalid','Diego Costa','(00) 00000-0004','active',85),
 ('d3000000-0000-4000-8000-000000000005'::uuid,'elisa.demo05@buddyclass.invalid','Elisa Ferreira','(00) 00000-0005','active',70),
 ('d3000000-0000-4000-8000-000000000006'::uuid,'felipe.demo06@buddyclass.invalid','Felipe Rodrigues','(00) 00000-0006','active',55),
 ('d3000000-0000-4000-8000-000000000007'::uuid,'marina.demo07@buddyclass.invalid','Marina Alves','(00) 00000-0007','active',40),
 ('d3000000-0000-4000-8000-000000000008'::uuid,'gabriela.demo08@buddyclass.invalid','Gabriela Almeida','(00) 00000-0008','invited',15),
 ('d3000000-0000-4000-8000-000000000009'::uuid,'henrique.demo09@buddyclass.invalid','Henrique Lima','(00) 00000-0009','inactive',200),
 ('d3000000-0000-4000-8000-000000000010'::uuid,'isabela.demo10@buddyclass.invalid','Isabela Rocha','(00) 00000-0010','inactive',210)
)
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,invited_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
select
 id,'authenticated','authenticated',email,
 '$2a$10$43qsZVCY/TRX7xdXj7mzoOnTQx5WoFzizUm/61EHpp4yywuT9SJja',
 now(),now(),
 jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
 jsonb_build_object('full_name',full_name,'phone',phone,'buddyclass_demo',true,'demo_seed','202612130016','demo_status',account_status,'entry_days',entry_days),
 now(),now()
from demo_users
where not exists(select 1 from auth.users u where u.id=demo_users.id)
on conflict(id) do nothing;

insert into public.profiles(id,full_name,email,phone,role)
select id,raw_user_meta_data->>'full_name',email,nullif(raw_user_meta_data->>'phone',''),'student'::public.app_role
from auth.users
where raw_user_meta_data->>'buddyclass_demo'='true' and raw_user_meta_data->>'demo_seed'='202612130016'
on conflict(id) do update set full_name=excluded.full_name,email=excluded.email,phone=excluded.phone,role='student',updated_at=now();

insert into public.student_profiles(profile_id,account_status,entry_date)
select id,raw_user_meta_data->>'demo_status',current_date-(raw_user_meta_data->>'entry_days')::integer
from auth.users
where raw_user_meta_data->>'buddyclass_demo'='true' and raw_user_meta_data->>'demo_seed'='202612130016'
on conflict(profile_id) do update set account_status=excluded.account_status,entry_date=excluded.entry_date;

insert into public.classes(id,name,description,status,start_date)
values
 ('d3100000-0000-4000-8000-000000000001','[DEMO] Inglês Essencial • A1','Turma fictícia para testar matrículas, agenda e preparação pré-aula.','active',current_date-90),
 ('d3100000-0000-4000-8000-000000000002','[DEMO] Conversação • A2','Turma fictícia para testar conversação e feedback.','active',current_date-70),
 ('d3100000-0000-4000-8000-000000000003','[DEMO] Inglês para Viagens • A1','Turma fictícia para testar conteúdos temáticos e atividades práticas.','active',current_date-60),
 ('d3100000-0000-4000-8000-000000000004','[DEMO] Business English • B1','Turma fictícia pausada para testar estados e histórico.','paused',current_date-45)
on conflict(id) do update set name=excluded.name,description=excluded.description,status=excluded.status,start_date=excluded.start_date;

insert into public.enrollments(id,class_id,student_id,status,enrolled_at,ended_at)
values
 ('d3110000-0000-4000-8000-000000000001','d3100000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001','active',now()-interval '145 days',null),
 ('d3110000-0000-4000-8000-000000000002','d3100000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000002','active',now()-interval '118 days',null),
 ('d3110000-0000-4000-8000-000000000003','d3100000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000003','active',now()-interval '98 days',null),
 ('d3110000-0000-4000-8000-000000000004','d3100000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000004','active',now()-interval '82 days',null),
 ('d3110000-0000-4000-8000-000000000005','d3100000-0000-4000-8000-000000000003','d3000000-0000-4000-8000-000000000005','active',now()-interval '68 days',null),
 ('d3110000-0000-4000-8000-000000000006','d3100000-0000-4000-8000-000000000003','d3000000-0000-4000-8000-000000000006','active',now()-interval '53 days',null),
 ('d3110000-0000-4000-8000-000000000007','d3100000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000007','active',now()-interval '38 days',null),
 ('d3110000-0000-4000-8000-000000000008','d3100000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000008','active',now()-interval '12 days',null),
 ('d3110000-0000-4000-8000-000000000009','d3100000-0000-4000-8000-000000000004','d3000000-0000-4000-8000-000000000009','withdrawn',now()-interval '180 days',now()-interval '90 days'),
 ('d3110000-0000-4000-8000-000000000010','d3100000-0000-4000-8000-000000000004','d3000000-0000-4000-8000-000000000010','completed',now()-interval '190 days',now()-interval '30 days')
on conflict(id) do nothing;

insert into public.recurrence_rules(id,class_id,weekday,local_time,duration_minutes,timezone,starts_on,ends_on,active)
values ('d3260000-0000-4000-8000-000000000001','d3100000-0000-4000-8000-000000000001',
 extract(dow from current_date)::smallint,time '19:00',60,'America/Sao_Paulo',current_date-14,current_date+35,true)
on conflict(id) do nothing;

insert into public.class_sessions(id,class_id,recurrence_rule_id,starts_at,duration_minutes,timezone,status,completed_at)
values
 ('d3250000-0000-4000-8000-000000000001','d3100000-0000-4000-8000-000000000001','d3260000-0000-4000-8000-000000000001',now()+interval '2 hours',60,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000002','d3100000-0000-4000-8000-000000000001','d3260000-0000-4000-8000-000000000001',((current_date+2)+time '19:00') at time zone 'America/Sao_Paulo',60,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000003','d3100000-0000-4000-8000-000000000001','d3260000-0000-4000-8000-000000000001',((current_date+9)+time '19:00') at time zone 'America/Sao_Paulo',60,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000004','d3100000-0000-4000-8000-000000000001',null,now()-interval '4 days',60,'America/Sao_Paulo','completed',now()-interval '4 days'+interval '60 minutes'),
 ('d3250000-0000-4000-8000-000000000005','d3100000-0000-4000-8000-000000000002',null,((current_date+1)+time '20:00') at time zone 'America/Sao_Paulo',60,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000006','d3100000-0000-4000-8000-000000000002',null,((current_date+8)+time '20:00') at time zone 'America/Sao_Paulo',60,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000007','d3100000-0000-4000-8000-000000000003',null,((current_date+3)+time '18:30') at time zone 'America/Sao_Paulo',75,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000008','d3100000-0000-4000-8000-000000000003',null,((current_date+10)+time '18:30') at time zone 'America/Sao_Paulo',75,'America/Sao_Paulo','scheduled',null),
 ('d3250000-0000-4000-8000-000000000009','d3100000-0000-4000-8000-000000000001',null,now()-interval '1 day',60,'America/Sao_Paulo','canceled',null)
on conflict(id) do nothing;

insert into public.courses(id,name,language_code)
values
 ('d3200000-0000-4000-8000-000000000001','[DEMO] English Foundations','en'),
 ('d3200000-0000-4000-8000-000000000002','[DEMO] English for Travel','en'),
 ('d3200000-0000-4000-8000-000000000003','[DEMO] Everyday Conversation','en')
on conflict(id) do update set name=excluded.name,language_code=excluded.language_code;

insert into public.modules(id,course_id,title,position)
values
 ('d3210000-0000-4000-8000-000000000001','d3200000-0000-4000-8000-000000000001','[DEMO] Greetings & Basics',1),
 ('d3210000-0000-4000-8000-000000000002','d3200000-0000-4000-8000-000000000001','[DEMO] Everyday Routines',2),
 ('d3210000-0000-4000-8000-000000000003','d3200000-0000-4000-8000-000000000002','[DEMO] Travel Essentials',1),
 ('d3210000-0000-4000-8000-000000000004','d3200000-0000-4000-8000-000000000002','[DEMO] Hotels & Food',2),
 ('d3210000-0000-4000-8000-000000000005','d3200000-0000-4000-8000-000000000003','[DEMO] Social English',1)
on conflict(id) do update set course_id=excluded.course_id,title=excluded.title,position=excluded.position;

insert into public.units(id,module_id,title,position)
values
 ('d3220000-0000-4000-8000-000000000001','d3210000-0000-4000-8000-000000000001','[DEMO] Greetings & Introductions',1),
 ('d3220000-0000-4000-8000-000000000002','d3210000-0000-4000-8000-000000000001','[DEMO] Numbers & Personal Details',2),
 ('d3220000-0000-4000-8000-000000000003','d3210000-0000-4000-8000-000000000002','[DEMO] Daily Routine',1),
 ('d3220000-0000-4000-8000-000000000004','d3210000-0000-4000-8000-000000000002','[DEMO] Time & Schedules',2),
 ('d3220000-0000-4000-8000-000000000005','d3210000-0000-4000-8000-000000000003','[DEMO] At the Airport',1),
 ('d3220000-0000-4000-8000-000000000006','d3210000-0000-4000-8000-000000000004','[DEMO] At the Hotel',1),
 ('d3220000-0000-4000-8000-000000000007','d3210000-0000-4000-8000-000000000004','[DEMO] Ordering at a Restaurant',2),
 ('d3220000-0000-4000-8000-000000000008','d3210000-0000-4000-8000-000000000005','[DEMO] Meeting New People',1),
 ('d3220000-0000-4000-8000-000000000009','d3210000-0000-4000-8000-000000000005','[DEMO] Talking About Work',2),
 ('d3220000-0000-4000-8000-000000000010','d3210000-0000-4000-8000-000000000003','[DEMO] Asking for Directions',3)
on conflict(id) do update set module_id=excluded.module_id,title=excluded.title,position=excluded.position;

insert into public.unit_versions(id,unit_id,version_number,change_note)
select
 ('d3230000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 ('d3220000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
 1,'[DEMO] Conteúdo inicial'
from generate_series(1,10) n
on conflict(id) do nothing;

update public.units u
set current_version_id=v.id
from public.unit_versions v
where v.unit_id=u.id and v.version_number=1
  and u.id between 'd3220000-0000-4000-8000-000000000001'::uuid and 'd3220000-0000-4000-8000-000000000010'::uuid;

insert into public.unit_sections(id,unit_version_id,section_type,title,body,position)
select
 ('d3240000-0000-4000-8000-'||lpad(x.n::text,12,'0'))::uuid,
 ('d3230000-0000-4000-8000-'||lpad(x.unit_no::text,12,'0'))::uuid,
 x.section_type,x.title,jsonb_build_object('content',x.content,'estimated_minutes',x.minutes,'demo',true),1
from (values
 (1,1,'preparation','[DEMO] Antes da aula','Revise hello, good morning e how are you. Leia em voz alta e tente lembrar a tradução.',10),
 (2,1,'lesson','[DEMO] Cumprimentos básicos','Use Hello em situações informais. Use Good morning pela manhã. Pergunte How are you? para iniciar uma conversa.',20),
 (3,2,'preparation','[DEMO] Antes da aula','Pratique números, telefone e soletração de nomes.',10),
 (4,2,'lesson','[DEMO] Informações pessoais','Aprenda a informar idade, número de telefone e sobrenome em inglês.',20),
 (5,3,'preparation','[DEMO] Antes da aula','Leia frases sobre rotina diária e identifique os verbos principais.',10),
 (6,3,'lesson','[DEMO] Rotina diária','Use o Simple Present para falar de hábitos: I wake up, I have breakfast e I go to work.',20),
 (7,4,'preparation','[DEMO] Antes da aula','Revise horários, dias da semana e expressões de frequência.',10),
 (8,4,'lesson','[DEMO] Horários e frequência','Pratique at seven o’clock, on Mondays, usually e sometimes.',20),
 (9,5,'preparation','[DEMO] Antes da aula','Imagine sua chegada ao aeroporto. Revise gate, boarding pass e reservation.',10),
 (10,5,'lesson','[DEMO] No aeroporto','Pratique perguntas sobre portões de embarque, cartões e horários.',20),
 (11,6,'preparation','[DEMO] Antes da aula','Revise reservation, check in, key card e breakfast.',10),
 (12,6,'lesson','[DEMO] No hotel','Aprenda a solicitar o check-in e perguntar sobre serviços do hotel.',20),
 (13,7,'preparation','[DEMO] Antes da aula','Revise nomes de bebidas, pratos e expressões de cortesia.',10),
 (14,7,'lesson','[DEMO] No restaurante','Use I would like para fazer pedidos de forma educada.',20),
 (15,8,'preparation','[DEMO] Antes da aula','Pratique apresentações, perguntas abertas e respostas curtas.',10),
 (16,8,'lesson','[DEMO] Conhecendo pessoas','Inicie conversas com Nice to meet you, Where are you from? e What do you do?',20),
 (17,9,'preparation','[DEMO] Antes da aula','Revise profissões, equipes e atividades de trabalho.',10),
 (18,9,'lesson','[DEMO] Falando sobre trabalho','Pratique I work as, I work with e My team is responsible for.',20),
 (19,10,'preparation','[DEMO] Antes da aula','Revise left, right, straight ahead e next to.',10),
 (20,10,'lesson','[DEMO] Pedindo direções','Pratique perguntas como How do I get to the station? e Is it far from here?',20)
) as x(n,unit_no,section_type,title,content,minutes)
on conflict(id) do update set unit_version_id=excluded.unit_version_id,section_type=excluded.section_type,title=excluded.title,body=excluded.body,position=excluded.position;

insert into public.learning_materials(id,unit_section_id,title,material_type,external_url,position)
values
 ('d3270000-0000-4000-8000-000000000001','d3240000-0000-4000-8000-000000000001','[DEMO] Cambridge Dictionary','link','https://dictionary.cambridge.org/',1),
 ('d3270000-0000-4000-8000-000000000002','d3240000-0000-4000-8000-000000000009','[DEMO] British Council LearnEnglish','link','https://learnenglish.britishcouncil.org/',1),
 ('d3270000-0000-4000-8000-000000000003','d3240000-0000-4000-8000-000000000015','[DEMO] Oxford Learner''s Dictionaries','link','https://www.oxfordlearnersdictionaries.com/',1)
on conflict(id) do nothing;

insert into public.class_modules(class_id,module_id,position)
values
 ('d3100000-0000-4000-8000-000000000001','d3210000-0000-4000-8000-000000000001',1),
 ('d3100000-0000-4000-8000-000000000001','d3210000-0000-4000-8000-000000000002',2),
 ('d3100000-0000-4000-8000-000000000002','d3210000-0000-4000-8000-000000000005',1),
 ('d3100000-0000-4000-8000-000000000003','d3210000-0000-4000-8000-000000000003',1),
 ('d3100000-0000-4000-8000-000000000003','d3210000-0000-4000-8000-000000000004',2),
 ('d3100000-0000-4000-8000-000000000004','d3210000-0000-4000-8000-000000000005',1)
on conflict(class_id,module_id) do nothing;

insert into public.unit_releases(class_id,unit_id)
values
 ('d3100000-0000-4000-8000-000000000001','d3220000-0000-4000-8000-000000000001'),
 ('d3100000-0000-4000-8000-000000000001','d3220000-0000-4000-8000-000000000002'),
 ('d3100000-0000-4000-8000-000000000001','d3220000-0000-4000-8000-000000000003'),
 ('d3100000-0000-4000-8000-000000000001','d3220000-0000-4000-8000-000000000004'),
 ('d3100000-0000-4000-8000-000000000002','d3220000-0000-4000-8000-000000000008'),
 ('d3100000-0000-4000-8000-000000000002','d3220000-0000-4000-8000-000000000009'),
 ('d3100000-0000-4000-8000-000000000003','d3220000-0000-4000-8000-000000000005'),
 ('d3100000-0000-4000-8000-000000000003','d3220000-0000-4000-8000-000000000006'),
 ('d3100000-0000-4000-8000-000000000003','d3220000-0000-4000-8000-000000000007'),
 ('d3100000-0000-4000-8000-000000000003','d3220000-0000-4000-8000-000000000010'),
 ('d3100000-0000-4000-8000-000000000004','d3220000-0000-4000-8000-000000000008'),
 ('d3100000-0000-4000-8000-000000000004','d3220000-0000-4000-8000-000000000009')
on conflict(class_id,unit_id) do nothing;

insert into public.activities(id,unit_version_id,title,instructions,position,active,activity_type,activity_phase,due_at)
values
 ('d3300000-0000-4000-8000-000000000001','d3230000-0000-4000-8000-000000000001','[DEMO] Cumprimentos e apresentações','Traduza cada palavra e frase. Responda individualmente a todos os itens.',1,true,'word_bank','preparation',now()+interval '3 days'),
 ('d3300000-0000-4000-8000-000000000002','d3230000-0000-4000-8000-000000000003','[DEMO] Minha rotina diária','Traduza as frases e identifique expressões de frequência.',1,true,'translation','preparation',now()+interval '2 days'),
 ('d3300000-0000-4000-8000-000000000003','d3230000-0000-4000-8000-000000000005','[DEMO] Situações no aeroporto','Responda como se estivesse viajando e precisasse de ajuda no aeroporto.',1,true,'conversation','live_class',now()+interval '5 days'),
 ('d3300000-0000-4000-8000-000000000004','d3230000-0000-4000-8000-000000000006','[DEMO] Check-in no hotel','Responda às perguntas usando frases completas e linguagem educada.',1,true,'question_answer','assessment',now()+interval '7 days'),
 ('d3300000-0000-4000-8000-000000000005','d3230000-0000-4000-8000-000000000008','[DEMO] Conhecendo pessoas','Pratique perguntas e respostas de uma primeira conversa.',1,true,'review','review',now()+interval '8 days'),
 ('d3300000-0000-4000-8000-000000000006','d3230000-0000-4000-8000-000000000002','[DEMO] Números e dados pessoais','Pratique números, dados pessoais e soletração.',1,true,'word_bank','preparation',now()+interval '4 days')
on conflict(id) do nothing;

insert into public.activity_items(id,activity_id,item_type,prompt,context,position)
values
 ('d3310000-0000-4000-8000-000000000001','d3300000-0000-4000-8000-000000000001','vocabulary','Hello','Cumprimento informal.',1),
 ('d3310000-0000-4000-8000-000000000002','d3300000-0000-4000-8000-000000000001','vocabulary','Good morning','Cumprimento usado pela manhã.',2),
 ('d3310000-0000-4000-8000-000000000003','d3300000-0000-4000-8000-000000000001','sentence','How are you?','Pergunta comum no início de uma conversa.',3),
 ('d3310000-0000-4000-8000-000000000004','d3300000-0000-4000-8000-000000000002','sentence','I wake up at seven.','Daily routine.',1),
 ('d3310000-0000-4000-8000-000000000005','d3300000-0000-4000-8000-000000000002','sentence','I have breakfast at home.','Daily routine.',2),
 ('d3310000-0000-4000-8000-000000000006','d3300000-0000-4000-8000-000000000002','vocabulary','Usually','Advérbio de frequência.',3),
 ('d3310000-0000-4000-8000-000000000007','d3300000-0000-4000-8000-000000000003','open','I have a reservation.','Na recepção ou no aeroporto.',1),
 ('d3310000-0000-4000-8000-000000000008','d3300000-0000-4000-8000-000000000003','vocabulary','Boarding pass','Documento para embarcar.',2),
 ('d3310000-0000-4000-8000-000000000009','d3300000-0000-4000-8000-000000000003','sentence','Where is gate twelve?','Pergunte onde fica o portão de embarque.',3),
 ('d3310000-0000-4000-8000-000000000010','d3300000-0000-4000-8000-000000000004','open','I would like to check in, please.','Frase educada para usar no hotel.',1),
 ('d3310000-0000-4000-8000-000000000011','d3300000-0000-4000-8000-000000000004','vocabulary','Key card','Cartão usado para abrir o quarto.',2),
 ('d3310000-0000-4000-8000-000000000012','d3300000-0000-4000-8000-000000000004','sentence','What time is breakfast?','Pergunte sobre o horário do café da manhã.',3),
 ('d3310000-0000-4000-8000-000000000013','d3300000-0000-4000-8000-000000000005','sentence','Nice to meet you.','Primeiro encontro.',1),
 ('d3310000-0000-4000-8000-000000000014','d3300000-0000-4000-8000-000000000005','open','What do you do?','Pergunta sobre profissão ou ocupação.',2),
 ('d3310000-0000-4000-8000-000000000015','d3300000-0000-4000-8000-000000000005','vocabulary','Colleague','Pessoa que trabalha com você.',3),
 ('d3310000-0000-4000-8000-000000000016','d3300000-0000-4000-8000-000000000006','vocabulary','Thirty-five','Número escrito por extenso.',1),
 ('d3310000-0000-4000-8000-000000000017','d3300000-0000-4000-8000-000000000006','sentence','My phone number is...','Complete com um número fictício.',2),
 ('d3310000-0000-4000-8000-000000000018','d3300000-0000-4000-8000-000000000006','open','How do you spell your last name?','Pergunta para soletrar o sobrenome.',3)
on conflict(id) do nothing;

insert into public.activity_item_keys(activity_item_id,expected_answer,notes,alternate_answers)
values
 ('d3310000-0000-4000-8000-000000000001','Olá','Cumprimento informal.','["Oi"]'::jsonb),
 ('d3310000-0000-4000-8000-000000000002','Bom dia','Cumprimento usado pela manhã.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000003','Como você está?','Aceitar variações naturais.','["Como vai você?"]'::jsonb),
 ('d3310000-0000-4000-8000-000000000004','Eu acordo às sete.','Simple Present.','["Eu acordo as sete."]'::jsonb),
 ('d3310000-0000-4000-8000-000000000005','Eu tomo café da manhã em casa.','Breakfast = café da manhã.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000006','Geralmente','Advérbio de frequência.','["Normalmente"]'::jsonb),
 ('d3310000-0000-4000-8000-000000000007','Tenho uma reserva.','Frase adequada ao contexto.','["Eu tenho uma reserva."]'::jsonb),
 ('d3310000-0000-4000-8000-000000000008','Cartão de embarque','Boarding pass.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000009','Onde fica o portão doze?','Gate = portão de embarque.','["Onde está o portão doze?"]'::jsonb),
 ('d3310000-0000-4000-8000-000000000010','Gostaria de fazer o check-in, por favor.','Linguagem educada.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000011','Cartão-chave','Key card.','["Cartão de acesso"]'::jsonb),
 ('d3310000-0000-4000-8000-000000000012','A que horas é o café da manhã?','Pergunta sobre horário.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000013','Prazer em conhecer você.','Expressão de apresentação.','["Prazer em conhecê-lo."]'::jsonb),
 ('d3310000-0000-4000-8000-000000000014','O que você faz?','Pergunta sobre ocupação.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000015','Colega','Colleague.','["Colega de trabalho"]'::jsonb),
 ('d3310000-0000-4000-8000-000000000016','Trinta e cinco','Número por extenso.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000017','Meu número de telefone é...','Aceitar qualquer número fictício.','[]'::jsonb),
 ('d3310000-0000-4000-8000-000000000018','Como se soletra seu sobrenome?','Spell = soletrar.','["Como você soletra seu sobrenome?"]'::jsonb)
on conflict(activity_item_id) do update set expected_answer=excluded.expected_answer,notes=excluded.notes,alternate_answers=excluded.alternate_answers;

insert into public.student_responses(id,enrollment_id,activity_id,response_text,attempt_number,submitted_at)
values
 ('d3400000-0000-4000-8000-000000000001','d3110000-0000-4000-8000-000000000001','d3300000-0000-4000-8000-000000000001',jsonb_build_object('d3310000-0000-4000-8000-000000000001','Olá','d3310000-0000-4000-8000-000000000002','Bom dia','d3310000-0000-4000-8000-000000000003','Como você está?')::text,1,now()-interval '2 days'),
 ('d3400000-0000-4000-8000-000000000002','d3110000-0000-4000-8000-000000000002','d3300000-0000-4000-8000-000000000001',jsonb_build_object('d3310000-0000-4000-8000-000000000001','Oi','d3310000-0000-4000-8000-000000000002','Boa noite','d3310000-0000-4000-8000-000000000003','Tudo bem?')::text,1,now()-interval '7 hours'),
 ('d3400000-0000-4000-8000-000000000003','d3110000-0000-4000-8000-000000000003','d3300000-0000-4000-8000-000000000002',jsonb_build_object('d3310000-0000-4000-8000-000000000004','Eu acordo às sete.','d3310000-0000-4000-8000-000000000005','Eu tomo café da manhã em casa.','d3310000-0000-4000-8000-000000000006','Às vezes')::text,1,now()-interval '4 hours'),
 ('d3400000-0000-4000-8000-000000000004','d3110000-0000-4000-8000-000000000004','d3300000-0000-4000-8000-000000000006',jsonb_build_object('d3310000-0000-4000-8000-000000000016','Trinta e cinco','d3310000-0000-4000-8000-000000000017','Meu número de telefone é 000000000','d3310000-0000-4000-8000-000000000018','Como se soletra seu sobrenome?')::text,1,now()-interval '1 day'),
 ('d3400000-0000-4000-8000-000000000005','d3110000-0000-4000-8000-000000000005','d3300000-0000-4000-8000-000000000003',jsonb_build_object('d3310000-0000-4000-8000-000000000007','Tenho uma reserva.','d3310000-0000-4000-8000-000000000008','Cartão de embarque','d3310000-0000-4000-8000-000000000009','Onde fica o portão 12?')::text,1,now()-interval '3 hours'),
 ('d3400000-0000-4000-8000-000000000006','d3110000-0000-4000-8000-000000000006','d3300000-0000-4000-8000-000000000004',jsonb_build_object('d3310000-0000-4000-8000-000000000010','I want to check in, please.','d3310000-0000-4000-8000-000000000011','Cartão-chave','d3310000-0000-4000-8000-000000000012','A que horas é o café da manhã?')::text,1,now()-interval '3 days'),
 ('d3400000-0000-4000-8000-000000000007','d3110000-0000-4000-8000-000000000007','d3300000-0000-4000-8000-000000000005',jsonb_build_object('d3310000-0000-4000-8000-000000000013','Prazer em conhecer você.','d3310000-0000-4000-8000-000000000014','O que você faz?','d3310000-0000-4000-8000-000000000015','Colega')::text,1,now()-interval '5 hours')
on conflict(id) do nothing;

insert into public.evaluation_attempts(id,response_id,result,feedback,evaluator,created_by,published_at,created_at)
select v.id,v.response_id,v.result,v.feedback,'teacher',admin.id,now()-v.age,now()-v.age
from (values
 ('d3410000-0000-4000-8000-000000000001'::uuid,'d3400000-0000-4000-8000-000000000001'::uuid,'almost','Muito bem! As três respostas estão adequadas. Na próxima tentativa, varie a resposta para How are you? com I am fine, thank you.','3 hours'::interval),
 ('d3410000-0000-4000-8000-000000000002'::uuid,'d3400000-0000-4000-8000-000000000004'::uuid,'correct','Excelente! Você traduziu os termos corretamente e construiu respostas claras. Continue praticando a pronúncia dos números.','20 hours'::interval),
 ('d3410000-0000-4000-8000-000000000003'::uuid,'d3400000-0000-4000-8000-000000000006'::uuid,'review','Boa tentativa. A frase I would like to check in, please é mais natural para solicitar o check-in. Revise a estrutura e tente novamente com o professor.','1 day'::interval)
) as v(id,response_id,result,feedback,age)
cross join (select id from public.profiles where role='admin' order by created_at limit 1) admin
on conflict(id) do nothing;

insert into public.student_preparations(enrollment_id,unit_id,completed_at)
values
 ('d3110000-0000-4000-8000-000000000001','d3220000-0000-4000-8000-000000000001',now()-interval '2 days'),
 ('d3110000-0000-4000-8000-000000000004','d3220000-0000-4000-8000-000000000002',now()-interval '1 day')
on conflict(enrollment_id,unit_id) do update set completed_at=excluded.completed_at;

insert into public.billing_profiles(student_id,amount,currency,due_day,payment_instructions,active)
values
 ('d3000000-0000-4000-8000-000000000001',250,'BRL',10,'[DEMO] Instruções de pagamento fictícias.',true),
 ('d3000000-0000-4000-8000-000000000002',280,'BRL',5,'[DEMO] Instruções de pagamento fictícias.',true),
 ('d3000000-0000-4000-8000-000000000003',240,'BRL',15,'[DEMO] Instruções de pagamento fictícias.',true),
 ('d3000000-0000-4000-8000-000000000005',320,'BRL',12,'[DEMO] Instruções de pagamento fictícias.',true),
 ('d3000000-0000-4000-8000-000000000006',300,'BRL',20,'[DEMO] Instruções de pagamento fictícias.',true),
 ('d3000000-0000-4000-8000-000000000007',220,'BRL',25,'[DEMO] Instruções de pagamento fictícias.',true)
on conflict(student_id) do update set amount=excluded.amount,currency=excluded.currency,due_day=excluded.due_day,payment_instructions=excluded.payment_instructions,active=excluded.active;

insert into public.billing_schedules(id,student_id,amount,currency,frequency,custom_interval_days,next_due_date,active)
values
 ('d3500000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001',250,'BRL','monthly',null,current_date+10,true),
 ('d3500000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000002',280,'BRL','monthly',null,current_date+5,true),
 ('d3500000-0000-4000-8000-000000000003','d3000000-0000-4000-8000-000000000003',240,'BRL','monthly',null,current_date+15,true),
 ('d3500000-0000-4000-8000-000000000004','d3000000-0000-4000-8000-000000000005',320,'BRL','biweekly',null,current_date+7,true),
 ('d3500000-0000-4000-8000-000000000005','d3000000-0000-4000-8000-000000000006',300,'BRL','monthly',null,current_date+20,true),
 ('d3500000-0000-4000-8000-000000000006','d3000000-0000-4000-8000-000000000007',110,'BRL','custom',14,current_date+14,true)
on conflict(id) do nothing;

insert into public.charges(id,student_id,schedule_id,amount,currency,due_date,status,created_at)
values
 ('d3510000-0000-4000-8000-000000000001','d3000000-0000-4000-8000-000000000001','d3500000-0000-4000-8000-000000000001',250,'BRL',current_date+3,'pending',now()-interval '1 day'),
 ('d3510000-0000-4000-8000-000000000002','d3000000-0000-4000-8000-000000000002','d3500000-0000-4000-8000-000000000002',280,'BRL',current_date-4,'paid',now()-interval '10 days'),
 ('d3510000-0000-4000-8000-000000000003','d3000000-0000-4000-8000-000000000003','d3500000-0000-4000-8000-000000000003',240,'BRL',current_date,'pending',now()-interval '2 days'),
 ('d3510000-0000-4000-8000-000000000004','d3000000-0000-4000-8000-000000000004',null,200,'BRL',current_date-10,'canceled',now()-interval '15 days'),
 ('d3510000-0000-4000-8000-000000000005','d3000000-0000-4000-8000-000000000005','d3500000-0000-4000-8000-000000000004',320,'BRL',current_date-7,'paid',now()-interval '20 days'),
 ('d3510000-0000-4000-8000-000000000006','d3000000-0000-4000-8000-000000000006','d3500000-0000-4000-8000-000000000005',300,'BRL',current_date+7,'pending',now()-interval '1 day'),
 ('d3510000-0000-4000-8000-000000000007','d3000000-0000-4000-8000-000000000007','d3500000-0000-4000-8000-000000000006',110,'BRL',current_date+12,'pending',now()-interval '1 day'),
 ('d3510000-0000-4000-8000-000000000008','d3000000-0000-4000-8000-000000000008',null,180,'BRL',current_date+5,'pending',now())
on conflict(id) do nothing;

insert into public.payment_records(id,charge_id,amount,confirmed_by,paid_at,note)
select v.id,v.charge_id,v.amount,admin.id,v.paid_at,v.note
from (values
 ('d3520000-0000-4000-8000-000000000001'::uuid,'d3510000-0000-4000-8000-000000000002'::uuid,280::numeric,now()-interval '3 days','[DEMO] Pagamento fictício confirmado.'),
 ('d3520000-0000-4000-8000-000000000002'::uuid,'d3510000-0000-4000-8000-000000000005'::uuid,320::numeric,now()-interval '6 days','[DEMO] Pagamento fictício confirmado.')
) as v(id,charge_id,amount,paid_at,note)
cross join (select id from public.profiles where role='admin' order by created_at limit 1) admin
on conflict(charge_id) do nothing;

insert into public.notifications(id,recipient_id,title,body,notification_type,is_read,is_completed,created_at)
select v.id,admin.id,v.title,v.body,v.notification_type,v.is_read,false,v.created_at
from (values
 ('d3600000-0000-4000-8000-000000000001'::uuid,'[DEMO] Preparação recebida','Bruno Martins enviou a preparação de cumprimentos.','preparation_submitted',false,now()-interval '7 hours'),
 ('d3600000-0000-4000-8000-000000000002'::uuid,'[DEMO] Aula próxima','A turma Inglês Essencial • A1 tem um encontro agendado.','upcoming_class',false,now()-interval '1 hour'),
 ('d3600000-0000-4000-8000-000000000003'::uuid,'[DEMO] Cobrança pendente','Há cobranças fictícias em aberto no financeiro.','charge_pending',true,now()-interval '1 day'),
 ('d3600000-0000-4000-8000-000000000004'::uuid,'[DEMO] Respostas para corrigir','Há respostas fictícias aguardando avaliação.','response_pending',false,now()-interval '2 hours')
) as v(id,title,body,notification_type,is_read,created_at)
cross join (select id from public.profiles where role='admin' order by created_at limit 1) admin
on conflict(id) do nothing;
