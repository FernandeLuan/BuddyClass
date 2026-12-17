# Governança do repositório Buddy Class

## Modelo de branches

O repositório opera com três branches permanentes:

| Branch | Finalidade | Regra |
|---|---|---|
| \`main\` | Produção | Única branch conectada à publicação do Worker. Alterações somente por PR aprovado. |
| \`backup/production-2026-12-17\` | Ponto de restauração | Snapshot imutável do commit de produção \`0ea2f8e177d78b991184c8e5d84931a0ee435e40\`. Não desenvolver nem fazer merge nela. |
| \`work/production-copy-2026-12-17\` | Desenvolvimento contínuo | Cópia de produção usada para os próximos ajustes. Abrir PR desta branch para \`main\`. |

Fluxo de trabalho:

1. Fazer alterações e commits somente em \`work/production-copy-2026-12-17\`.
2. Executar os checks do PR (build, Chromium, WebKit e Supabase local/efêmero).
3. Abrir PR de \`work/production-copy-2026-12-17\` para \`main\`.
4. Após merge, a automação \`.github/workflows/sync-work-branch.yml\` move a branch de trabalho para o commit exato integrado em produção, mas somente se ela ainda apontar para o head do PR mesclado. Isso impede sobrescrever trabalho novo feito após a abertura do PR.
5. A branch \`backup/production-2026-12-17\` permanece congelada como fotografia do estado anterior e não acompanha os deploys.

Não fazer push direto, force-push manual ou merge sem CI aprovado.

## Proteção manual das branches permanentes

A conexão usada nesta manutenção permite revisar arquivos e workflows, mas não expõe a operação administrativa de criar regras de proteção/rulesets. A configuração precisa ser revisada em GitHub → Settings → Rules → Rulesets.

Criar um ruleset para \`main\`:
- Require a pull request before merging.
- Require status checks to pass before merging.
- Require branches to be up to date before merging.
- Block force pushes.
- Block branch deletion.
- Não exigir aprovação de outra pessoa enquanto o repositório tiver apenas um mantenedor.

Status checks:
- \`Validate Buddy Class / build\`
- \`Buddy Class mobile E2E / Candidate mobile smoke (chromium)\`
- \`Buddy Class mobile E2E / Candidate mobile smoke (webkit)\`
- \`Buddy Class database integration / Supabase local integration tests\`

Também é recomendável proteger contra exclusão e force-push nas branches \`backup/production-2026-12-17\` e \`work/production-copy-2026-12-17\`. O endpoint de proteção de branch não ficou disponível pela integração desta revisão, portanto não afirmo que essas regras já estão ativas.

## Limpeza de branches antigas

O workflow \`.github/workflows/branch-cleanup.yml\` lê \`.github/branch-cleanup.json\`. Ele remove apenas branches explicitamente listadas, protegendo sempre:
- a branch padrão;
- \`main\`;
- \`backup/production-2026-12-17\`;
- \`work/production-copy-2026-12-17\`.

A lista de exclusão deve ser atualizada após cada manutenção, mantendo somente as três branches permanentes. PRs antigos fechados nesta revisão foram preservados no histórico do GitHub e registrados abaixo; seus branches serão removidos após o merge deste PR.

### PRs antigos encerrados sem merge nesta limpeza

| PR | Assunto | Branch | Head preservado no histórico |
|---|---|---|---|
| #73 | Retorno/cancelamento da autenticação no Safari | \`fix/auth-cancel-return-state\` | \`c73e2a649b11ab3fba13029e99ecec2511ed3d4e\` |
| #65 | Modal de atualização no admin/aluno | \`fix/shared-version-update-modal-actions\` | \`d630141a0641cbd99972c11ab064becc3ec2c9a5\` |
| #58 | Limite de convites e mensagens OAuth | \`fix/auth-invite-rate-limit-and-decoding\` | \`d91b2216b1eedd60b8fa3a242a3a5ddbad2b948a\` |
| #49 | Espaçamento, cabeçalho de turma e passkeys | \`fix/system-layout-class-actions-passkey\` | \`16596dc6cdd3cbdfa36d3fb43dc5df7e116143e4\` |

Os PRs foram fechados como trabalho antigo/divergente, não mesclados diretamente nesta manutenção. As correções ainda pertinentes de login Safari/passkey, mensagens OAuth/convites, monitor de versão compartilhado e orientação de configuração de passkeys foram reaplicadas seletivamente na PR atual. Os commits originais continuam no histórico do GitHub; o restante dos diffs antigos não foi reaplicado quando estava obsoleto ou conflitava com telas mais recentes.

## Permissões de GitHub Actions

GitHub → Settings → Actions → General:
- Workflow permissions: Read and write permissions, apenas se os workflows que atualizam branches forem mantidos ativos.
- Cada workflow deve limitar permissões por job.
- Não conceder secrets de produção a workflows de PR.

## Lockfile

O workflow \`.github/workflows/npm-lockfile-bootstrap.yml\` e a branch \`chore/npm-lockfile-bootstrap\` devem ser reavaliados: o projeto já usa \`npm ci\` e o lockfile versionado. Não manter automação que recrie branches de bootstrap se o lockfile está presente.

## Segurança dos workflows

- Workflows de PR usam apenas credenciais placeholder e Supabase efêmero/local.
- Nenhum fluxo de teste recebe \`SUPABASE_SERVICE_ROLE_KEY\` de produção.
- O smoke público da produção é somente leitura e não autentica contas artificiais.
- Migrations de banco são históricas e append-only; corrigir schema por migration nova, nunca reescrever uma migration aplicada.
