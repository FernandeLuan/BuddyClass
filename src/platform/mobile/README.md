# Mobile platform (prioridade de produto)

Este é o primeiro alvo de UX e implementação do Buddy Class.

- Telas mobile-first ficam em \`screens/\`.
- Layout e navegação móvel ficam em \`layouts/\`.
- CSS de navegação, login, safe areas e breakpoints mobile ficam em \`styles/\`.
- O mobile usa rolagem do documento, bottom navigation e formulários em coluna.
- Regras de domínio, tipos, cliente Supabase e primitives globais ficam em \`src/app\`, \`src/lib\` e \`src/components\`; não duplicar regras de negócio dentro da camada visual.
- Validar primeiro em larguras de 320, 375, 390 e 430 px.
