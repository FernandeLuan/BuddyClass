export type StudentPage = "Início" | "Atividades" | "Financeiro" | "Configuração";

export type AdminPage =
  | "Início"
  | "Alunos"
  | "Turmas"
  | "Atividades"
  | "Financeiro"
  | "Mais"
  | "Cursos e módulos"
  | "Respostas dos alunos"
  | "Atividades cadastradas"
  | "Dados para recebimento"
  | "Sistema";

export type Profile = {
  id: string;
  full_name: string;
  role: "admin" | "student";
  phone: string | null;
  student_profiles?: {
    account_status: "invited" | "active" | "inactive";
  } | Array<{
    account_status: "invited" | "active" | "inactive";
  }> | null;
};

export type StudentRow = {
  profile_id: string;
  account_status: "invited" | "active" | "inactive";
  entry_date: string;
  post_class_material_url: string | null;
  profile: {
    full_name: string;
    email: string | null;
    phone: string | null;
  } | null;
};

export type NavigationItem = {
  page: AdminPage;
  label: string;
  icon: string;
  description?: string;
  eyebrow?: string;
};

export type StudentNavigationItem = {
  page: StudentPage;
  label: string;
  icon: string;
};
