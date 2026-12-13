import { BuddyMascot3D } from "../mascot/BuddyMascot3D";

type MascotLoadingProps = {
  label: string;
  fullScreen?: boolean;
};

export function MascotLoading({ label, fullScreen = false }: MascotLoadingProps) {
  return (
    <main className={fullScreen ? "mascot-loading mascot-loading--screen" : "mascot-loading"} role="status" aria-live="polite">
      <BuddyMascot3D size="large" mode="loading" interactive={false} />
      <span className="mascot-loading__pulse" aria-hidden="true" />
      <strong>{label}</strong>
      <span className="sr-only">Aguarde enquanto o Buddy Class carrega.</span>
    </main>
  );
}
