# Buddy Class — dados de demonstração

A migration `202612130016_demo_dataset.sql` popula o projeto para testar as telas administrativas e a área do aluno.

## O que é criado

- 10 contas fictícias: 7 ativas, 1 convidada e 2 inativas.
- 4 turmas, 3 cursos, 5 módulos e 10 unidades com seções de preparação e aula.
- 9 encontros de agenda, com datas passadas e futuras e estados diferentes.
- 6 atividades independentes da Biblioteca, 18 perguntas abertas e gabaritos de referência privados.
- 7 respostas individuais: pendentes e avaliadas, com feedback publicado.
- Perfis e recorrências financeiras, 8 cobranças em diferentes estados e histórico de pagamentos.
- Notificações de demonstração para professor e alunos.

As atividades de demonstração são atribuídas diretamente às turmas, sem depender de cursos, módulos ou unidades da Biblioteca. Os objetos pedagógicos/comerciais usam o prefixo `[DEMO]`. Os e-mails usam o domínio reservado `.invalid`; não representam caixas postais reais nem recebem mensagens externas.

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

Para remover somente os dados fictícios, execute manualmente `supabase/seed/cleanup_demo_data.sql` no SQL Editor do Supabase. O script procura o marcador `buddyclass_demo=true` e os prefixos `[DEMO]`, sem remover registros que não tenham esses marcadores.

Não reutilize a senha compartilhada em contas reais.
