export type AdminPage =
  | "Início"
  | "Agenda"
  | "Alunos"
  | "Turmas"
  | "Atividades"
  | "Biblioteca"
  | "Financeiro"
  | "Mais";

export type Profile = {
  id: string;
  full_name: string;
  role: "admin" | "student";
  phone: string | null;
  student_profiles?: Array<{
    account_status: "invited" | "active" | "inactive";
  }> | null;
};

export type StudentRow = {
  profile_id: string;
  account_status: "invited" | "active" | "inactive";
  entry_date: string;
  profile: {
    full_name: string;
    email: string;
    phone: string | null;
  } | null;
};

export type NavigationItem = {
  page: AdminPage;
  label: string;
  icon: string;
};

export type PageMetadata = {
  title: string;
  description: string;
  icon: string;
  emptyTitle: string;
  emptyDescription: string;
};
