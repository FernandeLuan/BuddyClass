import { BuddyMascot3D } from "../../../../components/mascot/BuddyMascot3D";
import { Button } from "../../../../components/ui/Button";

type StudentHomePageProps = { fullName: string; onSignOut: () => void };

export function StudentHomePage({ fullName, onSignOut }: StudentHomePageProps) {
  return (
    <main className="student-welcome">
      <div className="student-welcome__card">
        <BuddyMascot3D size="large" mode="idle" />
        <span className="section-heading__eyebrow">BUDDY CLASS / ÁREA DO ALUNO</span>
        <h1>Olá, {fullName}!</h1>
        <p>Seu login funcionou. Esta conta entrou com o perfil de aluno.</p>
        <div className="student-welcome__notice">
          <strong>A área de aprendizagem ainda está em construção.</strong>
          <span>
            Se você é o professor e esperava acessar o painel de gestão, esta conta precisa
            receber o perfil de administrador no Supabase. Novas contas são criadas como aluno
            por segurança.
          </span>
        </div>
        <Button variant="secondary" onClick={onSignOut}>Sair da conta</Button>
      </div>
    </main>
  );
}
