import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type AppLanguage = "pt-BR" | "en";
const english: Record<string, string> = {
  "Navegação principal": "Main navigation",
  "Pular para o conteúdo": "Skip to content",
  "Ir para o início do Buddy Class": "Go to Buddy Class home",
  "Início": "Home",
  "Alunos": "Students",
  "Financeiro": "Finance",
  "Mais": "More",
  "Turma": "Class",
  "Atividades": "Activities",
  "Turmas": "Classes",
  "Dados para recebimento": "Payout details",
  "Cursos e módulos": "Courses and modules",
  "Respostas dos alunos": "Student responses",
  "Atividades cadastradas": "Published activities",
  "Gerencie turmas e encontros.": "Manage classes and lessons.",
  "Chave Pix e dados bancários.": "Pix key and bank details.",
  "Organize cursos e módulos.": "Organize courses and modules.",
  "Consulte e corrija respostas.": "Review and grade responses.",
  "Libere atividades por turma.": "Release activities to each class.",
  "Voltar para Mais": "Back to More",
  "GESTÃO DE TURMAS": "CLASS MANAGEMENT",
  "CONFIGURAÇÕES FINANCEIRAS": "FINANCIAL SETTINGS",
  "ORGANIZAÇÃO DO CONTEÚDO": "CONTENT ORGANIZATION",
  "ACOMPANHAMENTO": "PROGRESS",
  "PUBLICAÇÃO PARA AS TURMAS": "PUBLISH TO CLASSES",
  "Aparência": "Appearance",
  "Tema do aplicativo neste dispositivo.": "App theme on this device.",
  "Escolha entre acompanhar o iPhone, manter o modo claro ou forçar o modo escuro.": "Follow your device settings, use light mode, or force dark mode.",
  "Sistema": "System",
  "Claro": "Light",
  "Escuro": "Dark",
  "Segurança e acesso": "Security and access",
  "Passkeys, biometria e aparelhos autorizados.": "Passkeys, biometrics, and trusted devices.",
  "Agenda externa": "External calendar",
  "Google Agenda e Apple Calendar.": "Google Calendar and Apple Calendar.",
  "Notificações": "Notifications",
  "Alertas enviados para este aparelho.": "Alerts sent to this device.",
  "Sistema e versão": "System and version",
  "Versão instalada e atualização do Buddy Class.": "Installed version and Buddy Class updates.",
  "Idioma e tradução": "Language and translation",
  "Idioma da interface do aplicativo.": "Language used throughout the app.",
  "Escolha o idioma dos menus, configurações e telas do Buddy Class.": "Choose the language for Buddy Class menus, settings, and screens.",
  "Português (Brasil)": "Português (Brasil)",
  "English": "English",
  "Idioma": "Language",
  "Configurações": "Settings",
  "Preferências da conta": "Account preferences",
  "PREFERÊNCIAS DA CONTA": "ACCOUNT PREFERENCES",
  "Abra somente a seção que deseja alterar.": "Open only the section you want to change.",
  "Sair da conta": "Sign out",
  "Sair do Buddy Class?": "Sign out of Buddy Class?",
  "Sua sessão será encerrada neste dispositivo. Você poderá entrar novamente com sua conta.": "Your session on this device will end. You can sign in again with your account.",
  "Fechar": "Close",
  "Limpar filtros": "Clear filters",
  "Aplicar": "Apply",
  "Escolha quais alunos deseja visualizar.": "Choose which students to display.",
  "Buscar aluno pelo nome": "Search students by name",
  "Buscar alunos pelo nome completo": "Search students by full name",
  "Filtrar alunos": "Filter students",
  "Adicionar aluno": "Add student",
  "Alunos ativos": "Active students",
  "Alunos com acesso liberado ao Buddy Class.": "Students with access to Buddy Class.",
  "Convites pendentes": "Pending invitations",
  "Alunos inativos": "Inactive students",
  "Todos os alunos": "All students",
  "Nenhum resultado": "No results",
  "Nenhum aluno cadastrado": "No students registered",
  "Detalhes do aluno": "Student details",
  "Editar cadastro": "Edit student",
  "Novo aluno": "New student",
  "Nome do aluno": "Student name",
  "Buscar cobrança": "Search charges",
  "Buscar por nome do aluno, valor ou vencimento": "Search by student name, amount, or due date",
  "Filtrar cobranças": "Filter charges",
  "Registrar cobrança": "Create charge",
  "Cobranças em aberto": "Open charges",
  "Cobranças futuras e previstas": "Upcoming and projected charges",
  "Cobranças pagas": "Paid charges",
  "Cobranças canceladas": "Canceled charges",
  "Cobranças registradas": "Recorded charges",
  "Nenhuma cobrança encontrada": "No charges found",
  "Nenhuma cobrança registrada": "No charges recorded",
  "Detalhes da cobrança": "Charge details",
  "Editar cobrança": "Edit charge",
  "Editar recorrência": "Edit recurrence",
  "Parcela prevista da recorrência": "Scheduled recurring installment",
  "Nenhuma informação financeira": "No financial information",
  "Plano atual": "Current plan",
  "Minhas cobranças": "My charges",
  "Chave Pix copiada": "Pix key copied",
  "Copiar chave Pix": "Copy Pix key",
  "Nenhuma cobrança nesta situação": "No charges in this status",
  "Buscar turma": "Search classes",
  "Buscar turmas por nome ou descrição": "Search classes by name or description",
  "Abrir ações de turma": "Open class actions",
  "Ações de turma": "Class actions",
  "Ver alunos": "View students",
  "Editar situação da turma": "Edit class status",
  "Adicionar horário recorrente": "Add recurring schedule",
  "Editar horário": "Edit schedule",
  "Remover horário": "Remove schedule",
  "Nenhum aluno matriculado": "No students enrolled",
  "Use Adicionar aluno para escolher entre os cadastros ativos.": "Use Add student to choose from active student records.",
  "Nenhum horário recorrente": "No recurring schedule",
  "Vincular módulos": "Link modules",
  "Nenhum módulo disponível": "No modules available",
  "Cadastre os módulos em Atividades antes de vinculá-los a uma turma.": "Create modules under Activities before linking them to a class.",
  "Horários da turma": "Class schedule",
  "Adicionar alunos": "Add students",
  "Buscar aluno ativo": "Search active students",
  "Nenhum aluno disponível": "No students available",
  "Todos os alunos ativos já estão vinculados a esta turma ou ainda não há cadastros ativos.": "All active students are already linked to this class, or there are no active students yet.",
  "Editar turma": "Edit class",
  "Nova turma": "New class",
  "Etapa atual das atividades": "Current activity stage",
  "Pendentes": "Pending",
  "Enviadas": "Sent",
  "Concluídas": "Completed",
  "Nenhuma resposta pendente": "No pending responses",
  "Nenhuma atividade aguardando o aluno": "No activities waiting for the student",
  "Nenhuma atividade concluída": "No completed activities",
  "Nenhum módulo vinculado às turmas": "No modules linked to classes",
  "Não encontramos vínculos válidos": "No valid links found",
  "Nenhuma atividade cadastrada": "No activities registered",
  "Alternativas da questão": "Question choices",
  "Correção por questão": "Feedback by question",
  "Novo curso": "New course",
  "Editar curso": "Edit course",
  "Editar módulo": "Edit module",
  "Selecionar módulo": "Select module",
  "Arquivar módulo": "Archive module",
  "Alternativas, resposta do aluno e gabarito": "Choices, student answer, and answer key",
  "Associações respondidas e gabarito": "Answered matches and answer key",
  "Correção da questão": "Question grading",
  "Explique o que precisa ser ajustado ou reforce o acerto.": "Explain what needs correcting or reinforce the correct answer.",
  "Uma orientação geral para complementar os comentários de cada questão.": "General guidance to complement the comments on each question.",
  "Resumo do aluno": "Student overview",
  "Resumo das atividades": "Activity overview",
  "Abrir atividades disponíveis": "Open available activities",
  "Abrir atividades aguardando correção": "Open activities awaiting grading",
  "Abrir devolutivas do professor": "Open teacher feedback",
  "Calendário de aulas": "Lesson calendar",
  "Você ainda não está vinculado a uma turma": "You are not linked to a class yet",
  "Sua conta ainda não está vinculada a uma turma": "Your account is not linked to a class yet",
  "Nenhum módulo vinculado": "No linked modules",
  "Abrir material": "Open material",
  "Ativar neste aparelho": "Enable on this device",
  "Ativando...": "Enabling...",
  "Notificações ativadas neste aparelho.": "Notifications enabled on this device.",
  "Marcar todas como lidas": "Mark all as read",
  "Marcando notificações como lidas": "Marking notifications as read",
  "Fechar notificações": "Close notifications",
  "ERRO AO ABRIR A ÁREA": "ERROR OPENING THIS AREA",
  "Não foi possível carregar esta tela": "This screen could not be loaded",
  "O restante do Buddy Class continua disponível. Tente abrir a área novamente ou volte ao início.": "The rest of Buddy Class is still available. Try opening this area again or return home.",
  "Tentar novamente": "Try again",
  "Voltar ao início": "Back to home",
  "Não foi possível validar seu acesso": "Your access could not be verified",
  "Preparando seu espaço de inglês...": "Preparing your English learning space...",
  "Validando seu perfil...": "Verifying your profile."
};
type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  t: (text: string) => string;
};
const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  try {
    return window.localStorage.getItem("buddyclass-language") === "en" ? "en" : "pt-BR";
  } catch {
    return "pt-BR";
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(readInitialLanguage);
  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next);
    try { window.localStorage.setItem("buddyclass-language", next); } catch {}
  }, []);
  const t = useCallback((text: string) => {
    if (language === "pt-BR") return text;
    return english[text] ?? text;
  }, [language]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within LanguageProvider");
  return value;
}
