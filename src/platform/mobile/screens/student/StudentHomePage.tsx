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
        <p>Sua área de aprendizagem está sendo preparada. Em breve, você encontrará aqui suas aulas, preparações, atividades e progresso.</p>
        <Button variant="secondary" onClick={onSignOut}>Sair da conta</Button>
      </div>
    </main>
  );
}
