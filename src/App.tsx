import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { NotificationRow } from "./features/notifications/data";
import { supabase } from "./lib/supabase";
import type { AdminPage, Profile, StudentPage } from "./app/types";
import { navigateWithTransition } from "./app/navigation";
import { AdminAppShell } from "./platform/mobile/layouts/AdminAppShell";
import { StudentAppShell } from "./platform/mobile/layouts/StudentAppShell";
import { Button } from "./components/ui/Button";
import { invalidateCachedQueries, setQueryCacheScope } from "./lib/queryCache";
import { reportApplicationError } from "./lib/errorMonitoring";

type StudentActivityFocusCategory = "available" | "pending" | "feedback";

const LoginPage = lazy(() => import("./platform/mobile/screens/auth/LoginPage").then(module => ({ default: module.LoginPage })));
const PasswordRecoveryPage = lazy(() => import("./platform/mobile/screens/auth/PasswordRecoveryPage").then(module => ({ default: module.PasswordRecoveryPage })));
const HomePage = lazy(() => import("./platform/mobile/screens/admin/HomePage").then(module => ({ default: module.HomePage })));
const StudentsPage = lazy(() => import("./platform/mobile/screens/admin/StudentsPage").then(module => ({ default: module.StudentsPage })));
const ClassesPage = lazy(() => import("./platform/mobile/screens/admin/ClassesPage").then(module => ({ default: module.ClassesPage })));
const MorePage = lazy(() => import("./platform/mobile/screens/admin/MorePage").then(module => ({ default: module.MorePage })));
const FinancePage = lazy(() => import("./platform/mobile/screens/admin/FinancePage").then(module => ({ default: module.FinancePage })));
const PaymentSettingsPage = lazy(() => import("./platform/mobile/screens/admin/PaymentSettingsPage").then(module => ({ default: module.PaymentSettingsPage })));
const SystemPage = lazy(() => import("./platform/mobile/screens/admin/SystemPage").then(module => ({ default: module.SystemPage })));
const ActivitiesPage = lazy(() => import("./platform/mobile/screens/admin/ActivitiesPage").then(module => ({ default: module.ActivitiesPage })));
const StudentAreaPage = lazy(() => import("./platform/mobile/screens/student/StudentAreaPage").then(module => ({ default: module.StudentAreaPage })));

function AdminPageContent({
  page,
  onNavigate,
  displayName,
  focusResponseId,
  userId,
  onSignOut,
}: {
  page: AdminPage;
  onNavigate: (page: AdminPage) => void;
  displayName: string;
  focusResponseId: string | null;
  userId: string;
  onSignOut: () => void;
}) {
  const content = (() => {
    switch (page) {
      case "Início":
        return <HomePage displayName={displayName} onNavigate={onNavigate} />;
      case "Alunos":
        return <StudentsPage />;
      case "Turmas":
        return <ClassesPage />;
      case "Mais":
        return (
          <MorePage
            userId={userId}
            onSignOut={onSignOut}
            renderExpandedContent={(expandedPage) => (
              <AdminPageContent
                page={expandedPage}
                onNavigate={onNavigate}
                displayName={displayName}
                focusResponseId={focusResponseId}
                userId={userId}
                onSignOut={onSignOut}
              />
            )}
          />
        );
      case "Atividades":
        return <ActivitiesPage section="responses" focusResponseId={focusResponseId} />;
      case "Cursos e módulos":
        return <ActivitiesPage section="courses" />;
      case "Respostas dos alunos":
        return <ActivitiesPage section="responses" focusResponseId={focusResponseId} />;
      case "Atividades cadastradas":
        return <ActivitiesPage section="published" />;
      case "Financeiro":
        return <FinancePage />;
      case "Dados para recebimento":
        return <PaymentSettingsPage />;
      case "Sistema":
        return <SystemPage />;
      default:
        return null;
    }
  })();

  return <Suspense fallback={<div className="screen-route-loading" aria-hidden="true" />}>{content}</Suspense>;
}

function StudentHomePageSkeleton() {
  return (
    <div className="page-stack student-learning" aria-busy="true" aria-label="Carregando início">
      <section className="student-home-hero" aria-hidden="true">
        <div className="student-home-hero__top">
          <div className="student-home-hero__copy">
            <span className="student-home-skeleton student-home-skeleton--streak-title" />
            <span className="student-home-skeleton student-home-skeleton--streak-copy" />
          </div>
        </div>
        <div className="student-home-progress">
          <div className="student-home-progress__heading">
            <span className="student-home-skeleton student-home-skeleton--streak-copy" />
            <span className="student-home-skeleton student-home-skeleton--percentage" />
          </div>
          <div className="student-home-progress__visual">
            <span className="student-home-skeleton student-home-skeleton--progress" />
          </div>
        </div>
        <div className="student-home-metrics">
          {[0, 1, 2].map(index => (
            <div className="student-home-metric" key={index}>
              <span className="student-home-skeleton student-home-skeleton--metric" />
              <span className="student-home-metric__copy">
                <span className="student-home-skeleton student-home-skeleton--metric" />
                <span className="student-home-skeleton student-home-skeleton--streak-copy" />
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="student-home-section">
        <div className="student-home-section__heading"><h2>Próxima aula</h2></div>
        <div className="student-home-next-card student-home-next-card--loading" aria-hidden="true">
          <span /><span /><span />
        </div>
      </section>

      <section className="student-home-section">
        <div className="student-home-section__heading"><h2>Calendário de aulas</h2></div>
        <div className="dashboard-card dashboard-card--calendar student-calendar-card">
          <div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:10,marginBottom:14}}>
            <span className="student-home-skeleton student-home-skeleton--streak-title" />
            <span className="student-home-skeleton student-home-skeleton--streak-copy" />
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:6}}>
            {Array.from({length:21},(_,index)=>(
              <span className="month-calendar__day-skeleton" key={index} />
            ))}
          </div>
        </div>
      </section>

      <section className="student-home-streak" aria-hidden="true">
        <div className="student-home-streak__heading"><h2>Sua ofensiva</h2></div>
        <div className="student-home-streak__loading">
          <span className="student-home-skeleton student-home-skeleton--streak-title" />
          <span className="student-home-skeleton student-home-skeleton--streak-copy" />
          <span className="student-home-skeleton student-home-skeleton--streak-days" />
        </div>
      </section>
    </div>
  );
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

const PROFILE_ROLE_CACHE_PREFIX = "buddy-class:profile-role:";

/** Presentation hint only. All access is still validated against the live profile below. */
function readCachedProfileRole(userId: string): string | null {
  try {
    const role = window.localStorage.getItem(PROFILE_ROLE_CACHE_PREFIX + userId);
    return role === "student" || role === "admin" ? role : null;
  } catch {
    return null;
  }
}

function writeCachedProfileRole(userId: string, role: string): void {
  try {
    if (role === "student" || role === "admin") {
      window.localStorage.setItem(PROFILE_ROLE_CACHE_PREFIX + userId, role);
    }
  } catch {
    // The cache is optional; a browser storage restriction must not block sign-in.
  }
}

function clearCachedProfileRole(userId: string): void {
  try {
    window.localStorage.removeItem(PROFILE_ROLE_CACHE_PREFIX + userId);
  } catch {
    // The cache is optional; a browser storage restriction must not block sign-out.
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
  const [studentActivityFocusCategory, setStudentActivityFocusCategory] = useState<{category: StudentActivityFocusCategory; requestId: number} | null>(null);
  const studentActivityFocusRequestRef = useRef(0);
  const [adminFocusResponseId, setAdminFocusResponseId] = useState<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const signingOutRef = useRef(false);
  const receivedAuthEventRef = useRef(false);
  const interactiveSignInPendingRef = useRef(false);
  const navigate = (nextPage: AdminPage) => {
    if (nextPage === page) return;
    navigateWithTransition(() => setPage(nextPage));
  };
  const navigateStudent = (nextPage: StudentPage) => {
    if (nextPage === studentPage) return;
    // A dashboard shortcut is a one-shot navigation request. Clear it when the
    // student leaves Activities so it cannot reopen the same sheet on a later visit.
    if (nextPage !== "Atividades") {
      setStudentActivityFocusCategory(null);
      setStudentFocusEvaluationId(null);
      setStudentFocusActivityId(null);
    }
    navigateWithTransition(() => setStudentPage(nextPage));
  };
  const navigateStudentToActivityCategory = (category: StudentActivityFocusCategory) => {
    const requestId = studentActivityFocusRequestRef.current + 1;
    studentActivityFocusRequestRef.current = requestId;
    setStudentActivityFocusCategory({ category, requestId });
    setStudentFocusEvaluationId(null);
    setStudentFocusActivityId(null);
    navigateStudent("Atividades");
  };
  const handleStudentNotification = (notification: NotificationRow) => {
    setStudentActivityFocusCategory(null);
    if (notification.related_entity_type === "evaluation_attempt" && notification.related_entity_id) {
      invalidateCachedQueries("student:learning:");
      invalidateCachedQueries("student:dashboard-context:");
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
      invalidateCachedQueries("student:dashboard-context:");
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
        setStudentActivityFocusCategory(null);
        setAdminFocusResponseId(null);
      }

      setSession(nextSession);
      if (!nextSession) setPage("Início");
    };

    // Subscribe first so a slower getSession result cannot overwrite a newer auth event.
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      receivedAuthEventRef.current = true;
      if (event === "SIGNED_IN") interactiveSignInPendingRef.current = true;
      if (event === "SIGNED_OUT") interactiveSignInPendingRef.current = false;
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
  const hasCachedStudentRole = sessionUserId
    ? readCachedProfileRole(sessionUserId) === "student"
    : false;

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
            const nextProfile = data as unknown as Profile;

            if (!active) return;
            writeCachedProfileRole(sessionUserId, nextProfile.role);
            setProfile(nextProfile);
          }
        }
      } catch {
        if (active) setProfileError("Não foi possível consultar seu perfil. Verifique sua conexão.");
      } finally {
        if (active) {
          setProfileLoading(false);
          interactiveSignInPendingRef.current = false;
        }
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
    interactiveSignInPendingRef.current = false;
    if (session?.user.id) clearCachedProfileRole(session.user.id);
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
    return null;
  }

  if (!session) {
    return (
      <Suspense fallback={null}>
        <LoginPage onSignedIn={() => navigate("Início")} />
      </Suspense>
    );
  }

  if (passwordRecovery) {
    return (
      <Suspense fallback={null}>
        <PasswordRecoveryPage
          onComplete={() => setPasswordRecovery(false)}
          onCancel={() => signOut()}
        />
      </Suspense>
    );
  }

  if (profileError) {
    return <AccessDenied message={profileError} onSignOut={signOut} />;
  }

  if (profileLoading || !profile) {
    if (interactiveSignInPendingRef.current) {
      return (
        <Suspense fallback={null}>
          <LoginPage onSignedIn={() => navigate("Início")} isPreparing />
        </Suspense>
      );
    }
    if (sessionUserId && hasCachedStudentRole) {
      return (
        <StudentAppShell
          userId={sessionUserId}
          activePage="Início"
          onNavigate={navigateStudent}
          onSignOut={signOut}
          onNotificationSelect={handleStudentNotification}
        >
          <StudentHomePageSkeleton />
        </StudentAppShell>
      );
    }
    return null;
  }

  if (profile.role === "student") {
    return (
      <StudentAppShell userId={session.user.id} activePage={studentPage} onNavigate={navigateStudent} onSignOut={signOut} onNotificationSelect={handleStudentNotification}>
        <Suspense fallback={<StudentHomePageSkeleton />}>
          <StudentAreaPage
            fullName={profile.full_name}
            userId={session.user.id}
            section={studentPage}
            focusEvaluationId={studentFocusEvaluationId}
            focusActivityId={studentFocusActivityId}
            focusActivityCategory={studentActivityFocusCategory}
            onNavigateToActivityCategory={navigateStudentToActivityCategory}
          />
        </Suspense>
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
