import type { NavigationItem, StudentNavigationItem } from "./types";

export const mobileNavigation: NavigationItem[] = [
  { page: "Início", label: "Início", icon: "fa-house" },
  { page: "Alunos", label: "Alunos", icon: "fa-users" },
  { page: "Financeiro", label: "Financeiro", icon: "fa-wallet" },
  { page: "Mais", label: "Mais", icon: "fa-ellipsis" },
];

export const studentNavigation: StudentNavigationItem[] = [
  { page: "Início", label: "Início", icon: "fa-house" },
  { page: "Turma", label: "Turma", icon: "fa-chalkboard-user" },
  { page: "Atividades", label: "Atividades", icon: "fa-list-check" },
  { page: "Financeiro", label: "Financeiro", icon: "fa-wallet" },
];

export const moreNavigation: NavigationItem[] = [
  {
    page: "Turmas",
    label: "Turmas",
    icon: "fa-chalkboard-user",
    eyebrow: "GESTÃO DE TURMAS",
    description: "Gerencie seus grupos, alunos e encontros de aula.",
  },
  {
    page: "Dados para recebimento",
    label: "Dados para recebimento",
    icon: "fa-building-columns",
    eyebrow: "CONFIGURAÇÕES FINANCEIRAS",
    description: "Configure sua chave Pix e seus dados bancários para os alunos.",
  },
  {
    page: "Cursos e módulos",
    label: "Cursos e módulos",
    icon: "fa-book-open",
    eyebrow: "ORGANIZAÇÃO DO CONTEÚDO",
    description: "Consulte os cursos e gerencie a organização dos módulos."
  },
  {
    page: "Respostas dos alunos",
    label: "Respostas dos alunos",
    icon: "fa-comments",
    eyebrow: "ACOMPANHAMENTO",
    description: "Consulte, corrija e acompanhe as devolutivas.",
  },
  {
    page: "Atividades cadastradas",
    label: "Atividades cadastradas",
    icon: "fa-list-check",
    eyebrow: "PUBLICAÇÃO PARA AS TURMAS",
    description: "Selecione e libere cada atividade individualmente para cada turma.",
  },
  {
    page: "Sistema",
    label: "Sistema",
    icon: "fa-laptop-code",
    eyebrow: "VERSÃO E ATUALIZAÇÕES",
    description: "Consulte a versão instalada, o último commit e atualizações disponíveis.",
  },
];

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown;
};

let fallbackTransitionSequence = 0;

export function navigateWithTransition(update: () => void) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const documentWithTransitions = document as ViewTransitionDocument;
  const scrollToTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    const content = document.getElementById("main-content");
    content?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  };
  const commit = () => {
    update();
    scrollToTop();
    window.requestAnimationFrame(scrollToTop);
  };

  const animateFallback = () => {
    commit();
    if (reducedMotion) return;
    const content = document.getElementById("main-content");
    if (!content) return;

    fallbackTransitionSequence += 1;
    const sequence = fallbackTransitionSequence;
    content.classList.remove("is-navigating");
    void content.offsetWidth;
    content.classList.add("is-navigating");
    window.setTimeout(() => {
      if (fallbackTransitionSequence === sequence) content.classList.remove("is-navigating");
    }, 280);
  };

  if (!reducedMotion && typeof documentWithTransitions.startViewTransition === "function") {
    try {
      documentWithTransitions.startViewTransition(commit);
      return;
    } catch {
      // Older or interrupted transitions fall back to immediate navigation.
    }
  }

  animateFallback();
}
