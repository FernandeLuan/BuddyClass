import type { NavigationItem, StudentNavigationItem } from "./types";

export const mobileNavigation: NavigationItem[] = [
  { page: "Início", label: "Início", icon: "fa-house" },
  { page: "Alunos", label: "Alunos", icon: "fa-users" },
  { page: "Financeiro", label: "Financeiro", icon: "fa-wallet" },
  { page: "Mais", label: "Mais", icon: "fa-ellipsis" },
];

export const studentNavigation: StudentNavigationItem[] = [
  { page: "Início", label: "Início", icon: "fa-house" },
  { page: "Atividades", label: "Atividades", icon: "fa-list-check" },
  { page: "Financeiro", label: "Financeiro", icon: "fa-wallet" },
];

export const moreNavigation: NavigationItem[] = [
  {
    page: "Turmas",
    label: "Turmas",
    icon: "fa-chalkboard-user",
    description: "Grupos e encontros de aula",
  },
  {
    page: "Atividades",
    label: "Atividades",
    icon: "fa-list-check",
    description: "Atividades e preparação das aulas",
  },
];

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
