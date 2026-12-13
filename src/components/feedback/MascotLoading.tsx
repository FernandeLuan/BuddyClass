import { useEffect, useState } from "react";
import { BuddyMascot } from "../mascot/BuddyMascot";

type MascotLoadingProps = {
  label: string;
  fullScreen?: boolean;
};

// Avoid flashing a loader for fast requests. If loading lasts longer than
// 500 ms, show Buddy; never delay the app once the request has completed.
const LOADING_DISPLAY_DELAY_MS = 500;

export function MascotLoading({ label, fullScreen = false }: MascotLoadingProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(
      () => setVisible(true),
      LOADING_DISPLAY_DELAY_MS,
    );

    return () => window.clearTimeout(timeoutId);
  }, []);

  if (!visible) return null;

  return (
    <main
      className={fullScreen ? "mascot-loading mascot-loading--screen mascot-loading--visible" : "mascot-loading mascot-loading--visible"}
      role="status"
      aria-live="polite"
    >
      <BuddyMascot size="large" decorative />
      <span className="mascot-loading__pulse" aria-hidden="true" />
      <strong>{label}</strong>
      <span className="sr-only">Aguarde enquanto o Buddy Class carrega.</span>
    </main>
  );
}
