import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type DialogTone = "primary" | "danger" | "warning";
type ToastTone = "success" | "error" | "warning" | "info";

type ConfirmOptions = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: DialogTone;
  icon?: string;
};

type ToastMessage = {
  id: number;
  message: string;
  tone: ToastTone;
};

type FeedbackContextValue = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  notify: (message: string, tone?: ToastTone) => void;
};

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) throw new Error("useFeedback precisa estar dentro de FeedbackProvider.");
  return context;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<ConfirmOptions | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const resolveDialogRef = useRef<((confirmed: boolean) => void) | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const confirmButtonRef = useRef<HTMLButtonElement | null>(null);
  const toastIdRef = useRef(0);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolveDialogRef.current?.(false);
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    resolveDialogRef.current = resolve;
    setDialog(options);
  }), []);

  const finishDialog = useCallback((confirmed: boolean) => {
    const resolve = resolveDialogRef.current;
    resolveDialogRef.current = null;
    setDialog(null);
    resolve?.(confirmed);
  }, []);

  const notify = useCallback((message: string, tone: ToastTone = "success") => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, tone });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => confirmButtonRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finishDialog(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      const target = returnFocusRef.current;
      returnFocusRef.current = null;
      if (target?.isConnected) window.requestAnimationFrame(() => target.focus());
    };
  }, [dialog, finishDialog]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <FeedbackContext.Provider value={{ confirm, notify }}>
      {children}
      {dialog ? (
        <div
          className="feedback-dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) finishDialog(false);
          }}
        >
          <section
            className={`feedback-dialog feedback-dialog--${dialog.tone ?? "primary"}`}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="feedback-dialog-title"
            aria-describedby="feedback-dialog-description"
          >
            <header className="feedback-dialog__head">
              <span className="feedback-dialog__mark" aria-hidden="true">
                <i className={`fa-solid ${dialog.icon ?? "fa-circle-exclamation"}`} />
              </span>
              <div className="feedback-dialog__copy">
                <h2 id="feedback-dialog-title">{dialog.title}</h2>
                <p id="feedback-dialog-description">{dialog.description}</p>
              </div>
              <button
                className="feedback-dialog__close"
                type="button"
                onClick={() => finishDialog(false)}
                aria-label="Fechar"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </header>
            <footer className="feedback-dialog__footer">
              <button className="ui-button ui-button--secondary" type="button" onClick={() => finishDialog(false)}>
                {dialog.cancelLabel ?? "Cancelar"}
              </button>
              <button
                ref={confirmButtonRef}
                className={dialog.tone === "danger" ? "ui-button ui-button--danger" : "ui-button"}
                type="button"
                onClick={() => finishDialog(true)}
              >
                {dialog.confirmLabel}
              </button>
            </footer>
          </section>
        </div>
      ) : null}
      {toast ? (
        <div
          key={toast.id}
          className={`feedback-toast feedback-toast--${toast.tone}`}
          role={toast.tone === "error" ? "alert" : "status"}
          aria-live={toast.tone === "error" ? "assertive" : "polite"}
        >
          <span className="feedback-toast__icon" aria-hidden="true">
            <i className={`fa-solid ${toast.tone === "success" ? "fa-check" : toast.tone === "error" ? "fa-xmark" : toast.tone === "warning" ? "fa-triangle-exclamation" : "fa-info"}`} />
          </span>
          <span>{toast.message}</span>
        </div>
      ) : null}
    </FeedbackContext.Provider>
  );
}
