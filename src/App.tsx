import { Component, useEffect, useLayoutEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { NotificationRow } from "./features/notifications/data";
import { supabase } from "./lib/supabase";
import type { AdminPage, Profile, StudentPage } from "./app/types";
import { navigateWithTransition } from "./app/navigation";
import { LoginPage } from "./platform/mobile/screens/auth/LoginPage";
import { PasswordRecoveryPage } from "./platform/mobile/screens/auth/PasswordRecoveryPage";
import { HomePage } from "./platform/mobile/screens/admin/HomePage";
import { StudentsPage } from "./platform/mobile/screens/admin/StudentsPage";
import { ClassesPage } from "./platform/mobile/screens/admin/ClassesPage";
import { MorePage } from "./platform/mobile/screens/admin/MorePage";
import { FinancePage } from "./platform/mobile/screens/admin/FinancePage";
import { PaymentSettingsPage } from "./platform/mobile/screens/admin/PaymentSettingsPage";
import { SystemPage } from "./platform/mobile/screens/admin/SystemPage";
import { ActivitiesPage } from "./platform/mobile/screens/admin/ActivitiesPage";
import { StudentAreaPage } from "./platform/mobile/screens/student/StudentAreaPage";
import { AdminAppShell } from "./platform/mobile/layouts/AdminAppShell";
import { StudentAppShell } from "./platform/mobile/layouts/StudentAppShell";
import { MascotLoading } from "./components/feedback/MascotLoading";
import { Button } from "./components/ui/Button";
import { invalidateCachedQueries, setQueryCacheScope } from "./lib/queryCache";
import { reportApplicationError } from "./lib/errorMonitoring";

function AdminPageContent({
  page,
  onNavigate,
  displayName,
  focusResponseId,
  userId,
  onSignOut,
  inlineBack,
}: {
  page: AdminPage;
  onNavigate: (page: AdminPage) => void;
  displayName: string;
  focusResponseId: string | null;
  userId: string;
  onSignOut: () => void;
  inlineBack?: () => void;
}) {
  const backToMore = inlineBack ?? (() => onNavigate("Mais"));
  switch (page) {
    case "Início":
      return <HomePage displayName={displayName} onNavigate={onNavigate} />;
    case "Alunos":
      return <StudentsPage />;
    case "Turmas":
      return <ClassesPage onBack={backToMore} />;
    case "Mais":
      return (
        <MorePage
          userId={userId}
          onSignOut={onSignOut}
          renderExpandedContent={(expandedPage, onCollapse) => (
            <AdminPageContent
              page={expandedPage}
              onNavigate={onNavigate}
              displayName={displayName}
              focusResponseId={focusResponseId}
              userId={userId}
              onSignOut={onSignOut}
              inlineBack={onCollapse}
            />
          )}
        />
      );
    case "Atividades":
      return <ActivitiesPage section="responses" onBack={backToMore} focusResponseId={focusResponseId} />;
    case "Cursos e módulos":
      return <ActivitiesPage section="courses" onBack={backToMore} />;
    case "Respostas dos alunos":
      return <ActivitiesPage section="responses" onBack={backToMore} focusResponseId={focusResponseId} />;
    case "Atividades cadastradas":
      return <ActivitiesPage section="published" onBack={backToMore} />;
    case "Financeiro":
      return <FinancePage />;
    case "Dados para recebimento":
      return <PaymentSettingsPage onBack={backToMore} />;
    case "Sistema":
      return <SystemPage />;
    default:
      return null;
  }
}

class AdminPageErrorBoundary extends Component<{
  children: ReactNode;
  onNavigate: (page: AdminPage) => void;
}, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    reportApplicationError(error, "admin-screen");
  }

  render() {
    if (this.state.error) {
      return (
        <section className="feature-page">
          <div className="feature-panel" role="alert">
            <span className="section-heading__eyebrow">ERRO AO ABRIR A ÁREA</span>
            <h1>Não foi possível carregar esta tela</h1>
            <p>O restante do Buddy Class continua disponível. Tente abrir a área novamente ou volte ao início.</p>
            <p className="inline-error"><strong>Detalhe técnico:</strong> {this.state.error.message || "Erro de renderização sem mensagem."}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button type="button" className="ui-button ui-button--primary" onClick={() => this.setState({ error: null })}>
                Tentar novamente
              </button>
              <button type="button" className="ui-button ui-button--secondary" onClick={() => this.props.onNavigate("Início")}>
                Voltar ao início
              </button>
            </div>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

function AccessDenied({ message, onSignOut }: { message: string; onSignOut: () => void }) {
  return (
    <main className="auth-screen">
      <section className="access-card">
        <h1>Não foi possível validar seu acesso</h1>
        <p>{message}</p>
        <Button variant="secondary" onClick={onSignOut}>Sair da conta</Button>
      </section>
    </main>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [page, setPage] = useState<AdminPage>("Início");
  const [studentPage, setStudentPage] = useState<StudentPage>("Início");
  const [studentFocusEvaluationId, setStudentFocusEvaluationId] = useState<string | null>(null);
  const [studentFocusActivityId, setStudentFocusActivityId] = useState<string | null>(null);
  const [adminFocusResponseId, setAdminFocusResponseId] = useState<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const signingOutRef = useRef(false);
  const receivedAuthEventRef = useRef(false);
  const navigate = (nextPage: AdminPage) => {
    if (nextPage === page) return;
    navigateWithTransition(() => setPage(nextPage));
  };
  const navigateStudent = (nextPage: StudentPage) => {
    if (nextPage === studentPage) return;
    navigateWithTransition(() => setStudentPage(nextPage));
  };
  const handleStudentNotification = (notification: NotificationRow) => {
    if (notification.related_entity_type === "evaluation_attempt" && notification.related_entity_id) {
      invalidateCachedQueries("student:learning:");
      setStudentFocusEvaluationId(notification.related_entity_id);
      setStudentFocusActivityId(null);
      navigateStudent("Atividades");
      return;
    }
    if (notification.related_entity_type === "charge" && notification.related_entity_id) {
      invalidateCachedQueries("student:finance:");
      navigateStudent("Financeiro");
      return;
    }
    if (notification.related_entity_type === "activity" && notification.related_entity_id) {
      invalidateCachedQueries("student:learning:");
      setStudentFocusActivityId(notification.related_entity_id);
      setStudentFocusEvaluationId(null);
      navigateStudent("Atividades");
    }
  };
  const handleAdminNotification = (notification: NotificationRow) => {
    if (notification.related_entity_type === "student_response" && notification.related_entity_id) {
      invalidateCachedQueries("admin:activities:responses");
      setAdminFocusResponseId(notification.related_entity_id);
      navigate("Respostas dos alunos");
    }
  };

  useEffect(() => {
    setQueryCacheScope(session?.user.id ?? null);
  }, [session?.user.id]);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;

    const applySession = (nextSession: Session | null) => {
      const nextUserId = nextSession?.user.id ?? null;
      const accountChanged = activeUserIdRef.current !== nextUserId;
      activeUserIdRef.current = nextUserId;

      if (accountChanged) {
        setProfile(null);
        setProfileError("");
        setProfileLoading(Boolean(nextSession));
        setPage("Início");
        setStudentPage("Início");
        setStudentFocusEvaluationId(null);
        setStudentFocusActivityId(null);
        setAdminFocusResponseId(null);
      }

      setSession(nextSession);
      if (!nextSession) setPage("Início");
    };

    // Subscribe first so a slower getSession result cannot overwrite a newer auth event.
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      receivedAuthEventRef.current = true;
      applySession(nextSession);
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
      if (event === "SIGNED_OUT") setPasswordRecovery(false);
      setAuthReady(true);
    });

    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error && !receivedAuthEventRef.current) {
          setProfileError("Não foi possível recuperar sua sessão. Entre novamente.");
        }
        if (!receivedAuthEventRef.current) applySession(data.session);
        setAuthReady(true);
      })
      .catch(() => {
        if (active && !receivedAuthEventRef.current) {
          setProfileError("Não foi possível conectar ao serviço de autenticação.");
          setAuthReady(true);
        }
      });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const sessionUserId = session?.user.id ?? null;

  useLayoutEffect(() => {
    const scrollToTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      const content = document.getElementById("main-content");
      content?.scrollTo({ top: 0, left: 0, behavior: "auto" });
    };
    scrollToTop();
    const frame = window.requestAnimationFrame(scrollToTop);
    return () => window.cancelAnimationFrame(frame);
  }, [sessionUserId, profile?.role, page, studentPage]);

  useEffect(() => {
    if (!supabase || !sessionUserId) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }

    let active = true;
    setProfileLoading(true);
    setProfileError("");

    void (async () => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id,full_name,role,phone,student_profiles(account_status)")
          .eq("id", sessionUserId)
          .maybeSingle();
        if (!active) return;
        if (error) {
          const diagnostic = [error.code, error.message].filter(Boolean).join(" — ");
          setProfileError(
            "Sua senha foi aceita, mas a consulta do perfil falhou. " +
            "Detalhe técnico: " + diagnostic,
          );
        } else if (!data) {
          setProfileError(
            "Sua conta Google foi autenticada, mas este e-mail não possui cadastro no Buddy Class. " +
            "Peça ao administrador para cadastrar seu acesso.",
          );
        } else {
          const studentProfile = Array.isArray(data.student_profiles)
            ? data.student_profiles[0]
            : data.student_profiles;
          if (data.role === "student" && studentProfile?.account_status !== "active") {
            const accountStatus = studentProfile?.account_status;
            setProfileError(
              accountStatus === "invited"
                ? "Seu convite ainda não foi confirmado. Abra o convite enviado pelo Buddy Class para ativar seu acesso."
                : accountStatus === "inactive"
                  ? "Seu cadastro no Buddy Class está inativo. Entre em contato com o administrador."
                  : "Não encontramos um cadastro de aluno ativo para este e-mail. Entre em contato com o administrador.",
            );
          } else {
            setProfile(data as unknown as Profile);
          }
        }
      } catch {
        if (active) setProfileError("Não foi possível consultar seu perfil. Verifique sua conexão.");
      } finally {
        if (active) setProfileLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [sessionUserId]);

  const signOut = () => {
    if (!supabase || signingOutRef.current) return;
    signingOutRef.current = true;

    // Leave the authenticated area immediately; local session removal then finishes
    // through Supabase and its SIGNED_OUT event. This avoids keeping the user on an
    // authenticated screen while a refresh-token revocation request is pending.
    activeUserIdRef.current = null;
    setQueryCacheScope(null);
    setSession(null);
    setProfile(null);
    setProfileLoading(false);
    setProfileError("");
    setPasswordRecovery(false);
    setPage("Início");
    setStudentPage("Início");
    setStudentFocusEvaluationId(null);
    setStudentFocusActivityId(null);
    setAdminFocusResponseId(null);

    void supabase.auth.signOut({ scope: "local" })
      .then(({ error }) => {
        if (error) reportApplicationError(error, "auth-signout");
      })
      .catch((error: unknown) => {
        reportApplicationError(error, "auth-signout");
      })
      .finally(() => {
        signingOutRef.current = false;
      });
  };

  if (!authReady) {
    return <MascotLoading label="Preparando seu espaço de inglês..." fullScreen />;
  }

  if (!session) {
    return <LoginPage onSignedIn={() => navigate("Início")} />;
  }

  if (passwordRecovery) {
    return (
      <PasswordRecoveryPage
        onComplete={() => setPasswordRecovery(false)}
        onCancel={() => signOut()}
      />
    );
  }

  if (profileError) {
    return <AccessDenied message={profileError} onSignOut={signOut} />;
  }

  if (profileLoading || !profile) {
    return <MascotLoading label="Validando seu perfil..." fullScreen />;
  }

  if (profile.role === "student") {
    return (
      <StudentAppShell userId={session.user.id} activePage={studentPage} onNavigate={navigateStudent} onSignOut={signOut} onNotificationSelect={handleStudentNotification}>
        <StudentAreaPage
          fullName={profile.full_name}
          userId={session.user.id}
          section={studentPage}
          focusEvaluationId={studentFocusEvaluationId}
          focusActivityId={studentFocusActivityId}
          onNavigate={navigateStudent}
        />
      </StudentAppShell>
    );
  }

  const displayName = profile.full_name || session.user.email || "Professor";
  return (
    <AdminAppShell userId={session.user.id} activePage={page} onNavigate={navigate} onNotificationSelect={handleAdminNotification}>
      <AdminPageErrorBoundary key={page} onNavigate={navigate}>
        <AdminPageContent page={page} onNavigate={navigate} displayName={displayName} focusResponseId={adminFocusResponseId} userId={session.user.id} onSignOut={signOut}/>
      </AdminPageErrorBoundary>
    </AdminAppShell>
  );
}
