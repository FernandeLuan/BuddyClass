import type { AdminPage, NavigationItem, PageMetadata } from "./types";

export const mobileNavigation: NavigationItem[] = [
  { page: "Início", label: "Início", icon: "fa-house" },
  { page: "Agenda", label: "Agenda", icon: "fa-calendar-days" },
  { page: "Alunos", label: "Alunos", icon: "fa-users" },
  { page: "Atividades", label: "Atividades", icon: "fa-list-check" },
  { page: "Mais", label: "Mais", icon: "fa-ellipsis" },
];

export const desktopNavigation: NavigationItem[] = [
  { page: "Início", label: "Visão geral", icon: "fa-house" },
  { page: "Agenda", label: "Agenda", icon: "fa-calendar-days" },
  { page: "Alunos", label: "Alunos", icon: "fa-users" },
  { page: "Turmas", label: "Turmas", icon: "fa-chalkboard-user" },
  { page: "Atividades", label: "Atividades", icon: "fa-list-check" },
  { page: "Biblioteca", label: "Biblioteca", icon: "fa-book" },
  { page: "Financeiro", label: "Financeiro", icon: "fa-wallet" },
];

export const moreNavigation: NavigationItem[] = [
  { page: "Turmas", label: "Turmas", icon: "fa-chalkboard-user" },
  { page: "Biblioteca", label: "Biblioteca", icon: "fa-book-open" },
  { page: "Financeiro", label: "Financeiro", icon: "fa-wallet" },
];

export const pageMetadata: Record<AdminPage, PageMetadata> = {
  "Início": {
    title: "Visão geral",
    description: "Organize suas aulas de inglês e acompanhe a evolução dos alunos.",
    icon: "fa-house",
    emptyTitle: "Seu painel está pronto para começar",
    emptyDescription: "Cadastre turmas, organize a agenda e prepare a primeira unidade.",
  },
  Agenda: {
    title: "Agenda de aulas",
    description: "Acompanhe encontros, horários e links do Google Meet.",
    icon: "fa-calendar-days",
    emptyTitle: "Sua agenda começa aqui",
    emptyDescription: "Cadastre turmas e horários para visualizar seus próximos encontros.",
  },
  Alunos: {
    title: "Alunos",
    description: "Gerencie acessos individuais, matrículas e acompanhamento.",
    icon: "fa-users",
    emptyTitle: "Nenhum aluno cadastrado",
    emptyDescription: "Os alunos aparecerão aqui depois que suas contas forem provisionadas.",
  },
  Turmas: {
    title: "Turmas",
    description: "Organize grupos, encontros e sequências de aprendizagem.",
    icon: "fa-chalkboard-user",
    emptyTitle: "Crie sua primeira turma",
    emptyDescription: "Cada turma terá seus estudantes, agenda e conteúdos.",
  },
  Atividades: {
    title: "Atividades",
    description: "Acompanhe preparações, respostas e correções.",
    icon: "fa-list-check",
    emptyTitle: "Nenhuma atividade por enquanto",
    emptyDescription: "As atividades aparecerão aqui quando forem criadas e liberadas.",
  },
  Biblioteca: {
    title: "Biblioteca",
    description: "Organize materiais, módulos e unidades de inglês.",
    icon: "fa-book",
    emptyTitle: "Sua biblioteca está vazia",
    emptyDescription: "Os módulos e unidades serão organizados nesta área.",
  },
  Financeiro: {
    title: "Financeiro",
    description: "Acompanhe cobranças, mensalidades e pagamentos.",
    icon: "fa-wallet",
    emptyTitle: "Nenhuma cobrança registrada",
    emptyDescription: "Os lançamentos serão configurados individualmente para cada estudante.",
  },
  Mais: {
    title: "Mais opções",
    description: "Acesse outras áreas de gestão do Buddy Class.",
    icon: "fa-grid-2",
    emptyTitle: "Outras áreas",
    emptyDescription: "Escolha uma área para continuar.",
  },
};

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown;
};

export function navigateWithTransition(update: () => void) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const documentWithTransitions = document as ViewTransitionDocument;
  const commit = () => {
    update();
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  };

  if (!reducedMotion && typeof documentWithTransitions.startViewTransition === "function") {
    try {
      documentWithTransitions.startViewTransition(commit);
      return;
    } catch {
      // Older or interrupted transitions fall back to immediate navigation.
    }
  }

  commit();
}
