# Assinatura do calendário do Buddy Class

O painel Configurações → Agenda externa gera um link privado ICS individual para cada conta.

- Administradores recebem os encontros de todas as turmas.
- Alunos recebem somente encontros das turmas em que têm matrícula ativa.
- O feed contém 30 dias anteriores e até 365 dias futuros.
- Novos encontros, reagendamentos e cancelamentos aparecem quando o provedor externo atualiza a assinatura.
- O token bruto é mostrado uma única vez e guardado localmente no dispositivo; o banco armazena apenas o digest SHA-256.
- Criar outro link revoga o anterior. O usuário também pode revogar o link atual em Configurações.
- Um aluno inativado deixa de acessar o feed mesmo que conserve o link antigo.

Google Agenda aceita o endereço ICS como calendário por URL. Apple Calendar aceita o esquema `webcal://`. A atualização é unidirecional: alterações feitas no Google/Apple não retornam ao Buddy Class.
