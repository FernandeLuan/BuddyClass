# Homologação

O procedimento oficial está centralizado em [qa-runbook.md](qa-runbook.md).

Use somente o workflow **Buddy Class production QA** e as contas técnicas `qa-admin@buddyclass.test` e `qa-student@buddyclass.test`, provisionadas pela rotina `scripts/qa/seed-test-data.mjs`.

O antigo fluxo alternativo com `qa-admin@buddyclass.invalid`, `qa-student@buddyclass.invalid` e secrets `E2E_ADMIN_PASSWORD`/`E2E_STUDENT_PASSWORD` foi descontinuado para evitar duas massas e duas convenções de autenticação.

Consulte o runbook para configurar secrets, executar seed/teste/cleanup e interpretar a cobertura e suas limitações.
