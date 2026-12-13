# Dados de demonstração — desativados

O conjunto sintético criado historicamente pela migration `202612130016_demo_dataset.sql` foi aposentado.

A migration `202612130024_remove_demo_seed_data.sql` remove somente os registros identificados pelo marcador de seed `buddyclass_demo=true` e `demo_seed=202612130016`, além dos registros vinculados aos identificadores reservados do dataset de demonstração.

Contas reais do professor e quaisquer registros sem os marcadores/identificadores de demonstração são preservados.

As migrations históricas de seed permanecem no repositório porque já fazem parte do histórico versionado do Supabase. Não as execute manualmente nem reutilize as credenciais fictícias documentadas em versões anteriores deste arquivo.
