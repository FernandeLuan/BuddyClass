import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import type { AdminPage, Profile } from "./app/types";
import { navigateWithTransition } from "./app/navigation";
import { LoginPage } from "./platform/mobile/screens/auth/LoginPage";
import { PasswordRecoveryPage } from "./platform/mobile/screens/auth/PasswordRecoveryPage";
import { HomePage } from "./platform/mobile/screens/admin/HomePage";
import { StudentsPage } from "./platform/mobile/screens/admin/StudentsPage";
import { AgendaPage } from "./platform/mobile/screens/admin/AgendaPage";
import { ClassesPage } from "./platform/mobile/screens/admin/ClassesPage";
import { MorePage } from "./platform/mobile/screens/admin/MorePage";
import { PlaceholderPage } from "./platform/mobile/screens/admin/PlaceholderPage";
import { ActivitiesPage } from "./platform/mobile/screens/admin/ActivitiesPage";
import { LibraryPage } from "./platform/mobile/screens/admin/LibraryPage";
import { StudentHomePage } from "./platform/mobile/screens/student/StudentHomePage";
import { MascotLoading } from "./components/feedback/MascotLoading";
import { Button } from "./components/ui/Button";
import { MobileAppShell } from "./platform/mobile/layouts/MobileAppShell";
import { setQueryCacheScope } from "./lib/queryCache";

function AdminPageContent({
  page,
  onNavigate,
}: {
  page: AdminPage;
  onNavigate: (page: AdminPage) => void;
}) {
  switch (page) {
    case "Início":
      return <HomePage onNavigate={onNavigate} />;
    case "Agenda":
      return <AgendaPage />;
    case "Alunos":
      return <StudentsPage />;
    case "Turmas":
      return <ClassesPage />;
    case "Mais":
      return <MorePage onNavigate={onNavigate} />;
    case "Atividades":
      return <ActivitiesPage />;
    case "Biblioteca":
      return <LibraryPage />;
    case "Financeiro":
      return <PlaceholderPage page={page} />;
    default:
      return null;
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
  const activeUserIdRef = useRef<string | null>(null);
  const receivedAuthEventRef = useRef(false);
  const navigate = (nextPage: AdminPage) => navigateWithTransition(() => setPage(nextPage));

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
          .select("id,full_name,role,phone")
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
            "Sua conta foi autenticada, mas ainda não possui um perfil Buddy Class. " +
            "O administrador precisa provisionar o perfil antes do primeiro acesso.",
          );
        } else {
          setProfile(data as Profile);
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
    void supabase?.auth.signOut();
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
    return <StudentHomePage fullName={profile.full_name} userId={session.user.id} onSignOut={signOut} />;
  }

  const displayName = profile.full_name || session.user.email || "Professor";
  const content = (
    <AdminPageContent page={page} onNavigate={navigate} />
  );

  return (
    <MobileAppShell
      activePage={page}
      displayName={displayName}
      onNavigate={navigate}
      onSignOut={signOut}
    >
      {content}
    </MobileAppShell>
  );
}
