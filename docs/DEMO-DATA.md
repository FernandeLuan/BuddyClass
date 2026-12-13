# Buddy Class — dados de demonstração

A migration `202612130016_demo_dataset.sql` cria dados fictícios para validar as áreas do professor e do aluno.

## O que permanece como massa de teste

- 10 contas fictícias: 7 ativas, 1 convidada e 2 inativas.
- 4 turmas, 3 cursos e 5 módulos.
- 9 encontros de agenda, com datas passadas e futuras e estados diferentes.
- Perfis, recorrências financeiras, 8 cobranças em diferentes estados e histórico de pagamentos.
- Notificações de demonstração para professor e alunos.

A migration `202612130023_unify_module_activity_model.sql` remove os exemplos antigos baseados em unidades e atividades vinculadas diretamente à turma, incluindo suas respostas e correções fictícias. O cadastro de atividades deve ser exercitado pelo fluxo atual: criar no módulo, montar lote para a turma e liberar.

Os e-mails usam o domínio reservado `.invalid`; não representam caixas postais reais nem recebem mensagens externas.

## Acesso à área do aluno

As contas ativas entram por e-mail e senha. O login Google não é configurado para estas contas.

Senha compartilhada: `BuddyClassDemo!2026`

- `ana.demo01@buddyclass.invalid` — Ana Beatriz Souza
- `bruno.demo02@buddyclass.invalid` — Bruno Martins
- `camila.demo03@buddyclass.invalid` — Camila Oliveira
- `diego.demo04@buddyclass.invalid` — Diego Costa
- `elisa.demo05@buddyclass.invalid` — Elisa Ferreira
- `felipe.demo06@buddyclass.invalid` — Felipe Rodrigues
- `marina.demo07@buddyclass.invalid` — Marina Alves

Status especial:
- `gabriela.demo08@buddyclass.invalid` — convidada; acesso bloqueado.
- `henrique.demo09@buddyclass.invalid` — inativo.
- `isabela.demo10@buddyclass.invalid` — inativa.

## Limpeza

Para remover somente os dados fictícios remanescentes, execute manualmente `supabase/seed/cleanup_demo_data.sql` no SQL Editor do Supabase. O script procura o marcador `buddyclass_demo=true` e os prefixos `[DEMO]`, sem remover registros que não tenham esses marcadores.

Não reutilize a senha compartilhada em contas reais.
