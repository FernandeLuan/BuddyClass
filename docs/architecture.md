# Arquitetura inicial — Buddy Class

## Princípios

1. Aplicação de uso privado do professor, com contas individuais para alunos.
2. Frontend React/Vite/TypeScript; backend gerenciado pelo Supabase.
3. Autorização sempre aplicada no PostgreSQL por RLS e validada também nas operações de domínio.
4. Interface mobile-first; experiências mobile e desktop podem divergir, compartilhando regras e serviços.
5. Nenhum serviço pago ou upgrade é habilitado sem aprovação explícita.
6. Nenhum dado real de aluno, segredo ou credencial é versionado.

## Contextos de domínio

- Identidade: profiles, student_profiles, invitations e preferências.
- Turmas: classes, enrollments e class_modules.
- Biblioteca: courses, modules, units, unit_versions, unit_sections e learning_materials.
- Agenda: recurrence_rules, class_sessions, session_relations e unit_releases.
- Aprendizagem: student_preparations, student_activities, student_responses, evaluation_attempts e help_requests.
- Financeiro: billing_profiles, billing_schedules, charges e payment_records.
- Plataforma: notifications, audit_logs, automation_runs e system_metric_snapshots.

A lista é conceitual; antes das migrações, revisar normalização, chaves, índices, retenção e políticas para evitar tabelas ou fontes de verdade redundantes.

## Regras críticas

- Um aluno pode estar matriculado em várias turmas; dados privados permanecem isolados por aluno/matrícula.
- A conclusão de uma sessão libera exatamente as próximas duas unidades, uma única vez. Cancelamento não libera conteúdo.
- Respostas e avaliações apontam para a versão de conteúdo utilizada.
- Conteúdo publicado não é sobrescrito silenciosamente; correções geram nova versão.
- Cobranças e pagamentos mantêm histórico auditável; confirmação de pagamento é manual.
- Aluno não altera papel, matrícula, cobrança, pagamento ou progresso protegido.
- Conta inativa não acessa o sistema; reativação não restaura matrículas nem recorrências financeiras automaticamente.

## Segurança

- Supabase Auth é a fonte de identidade.
- O frontend usa somente a chave publicável/anon com RLS habilitado.
- A chave service_role nunca é enviada ao navegador.
- Papel administrativo é atribuído por operação confiável, nunca por cadastro aberto ou atualização do próprio perfil.
- Políticas RLS devem cobrir leitura e escrita em cada tabela exposta.
- Funções privilegiadas devem validar ator, estado, matrícula, idempotência e registrar auditoria.

## Infraestrutura

- GitHub privado para código.
- Cloudflare Pages Free para frontend estático, após validação de limites e configuração.
- Supabase Free para Auth e PostgreSQL, sujeito aos limites e à política de pausa do plano.
- Materiais pesados ficam em serviços externos; o banco guarda metadados e URLs HTTPS validadas.

## Fora do primeiro corte

- Hospedagem de videochamadas.
- Armazenamento de PDFs, vídeos ou arquivos grandes.
- Integração bancária/Pix automática.
- Correção por IA ativada por padrão.
- Envio de e-mail ou push até validar uma implementação gratuita e segura.

## Pendências antes de produção

- Criar/conectar projeto Supabase Free.
- Definir OAuth Google e URLs de redirecionamento.
- Implementar e testar migrações e RLS.
- Configurar Cloudflare Pages e variáveis de ambiente.
- Implementar testes automatizados de autorização e fluxos críticos.
- Definir rotina de exportação/backup compatível com custo zero; o plano Free não deve ser tratado como backup automático.
