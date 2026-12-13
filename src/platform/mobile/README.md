# Mobile platform

Esta é a plataforma ativa do Buddy Class. A implementação é mobile-first.

- `screens/admin/`: telas do professor.
- `screens/student/`: área e fluxos do aluno.
- `screens/auth/`: autenticação e recuperação de senha.
- `layouts/`: shells e navegação inferior de cada perfil.
- `styles/`: estilos de componentes, layouts e regras específicas do mobile.
- `src/styles/`: tokens, base e preferências globais realmente compartilháveis.
- `src/components/`: componentes React reutilizáveis; não colocar aqui estilos exclusivos do shell mobile.
- `src/lib/`: cliente Supabase, cache e utilitários de infraestrutura.

O ponto de entrada de estilos desta plataforma é `styles/index.css`. Ele mantém os estilos de componentes e layouts separados da base global, preservando a ordem de cascata.

Validar primeiro em larguras de 320, 375, 390 e 430 px. A plataforma Web permanece reservada e deve possuir shell, telas e estilos próprios.
