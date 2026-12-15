# Governança do repositório Buddy Class

## Estado esperado da branch principal

A branch padrão é `main`. Todas as alterações de produto e manutenção devem entrar por Pull Request. Não fazer push direto, force-push ou merge sem CI aprovado.

## Proteção manual da main

A conexão de automação usada nesta manutenção permite revisar e alterar arquivos/workflows, mas não expõe a operação administrativa de criar regras de proteção/rulesets. Para concluir esta configuração, abra:

GitHub → Settings → Rules → Rulesets → New ruleset → New branch ruleset.

Configure:
- Nome: `Protect main`.
- Target: branch `main`.
- Require a pull request before merging.
- Require status checks to pass before merging.
- Require branches to be up to date before merging.
- Block force pushes.
- Block branch deletion.
- Não exigir aprovação de outra pessoa enquanto o repositório for operado por uma única pessoa.

Status checks para exigir:
- `Validate Buddy Class / build`
- `Buddy Class mobile E2E / Candidate mobile smoke (chromium)`
- `Buddy Class mobile E2E / Candidate mobile smoke (webkit)`
- `Buddy Class database integration / Supabase local integration tests`

O workflow de integração do banco foi configurado para executar em todas as PRs, para que esse check esteja sempre presente.

## Permissões de GitHub Actions

GitHub → Settings → Actions → General:
- Workflow permissions: Read and write permissions.
- Permitir que Actions crie e atualize branches.
- Habilitar **Allow GitHub Actions to create and approve pull requests** para o workflow de lockfile.
- Manter o token padrão em Read and write permissions; os workflows limitam explicitamente os escopos de cada job.

O workflow `.github/workflows/branch-cleanup.yml` apaga apenas branches explicitamente listadas em `.github/branch-cleanup.json`, após merge de PR ou alteração do manifesto na `main`. A lista atual contém branches de PRs já mesclados e experimentos antigos revisados; a branch padrão nunca é removida.

## Lockfile

O workflow `.github/workflows/npm-lockfile-bootstrap.yml` gera `package-lock.json` usando Node definido em `.node-version` e npm 10.9.9, publica a branch `chore/npm-lockfile-bootstrap` e abre um PR de revisão automaticamente quando houver atualização do `package.json`. Após o lockfile inicial ser mesclado, CI, integração, E2E e deploy usam `npm ci` sem fallback.

## QA de produção

As instruções e secrets necessários estão em [qa-runbook.md](qa-runbook.md). Nunca colocar service-role keys ou senhas em arquivos do repositório, issues, comentários ou logs.
