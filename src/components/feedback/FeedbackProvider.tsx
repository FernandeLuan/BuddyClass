import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Modal } from "../ui/Modal";
import { TouchFeedback } from "./TouchFeedback";

type DialogTone = "primary" | "danger" | "warning";
type ToastTone = "success" | "error" | "warning" | "info";
type ConfirmOptions = { title: string; description: string; confirmLabel: string; cancelLabel?: string; tone?: DialogTone; icon?: string };
type ToastMessage = { id: number; message: string; tone: ToastTone };
type FeedbackContextValue = { confirm: (options: ConfirmOptions) => Promise<boolean>; notify: (message: string, tone?: ToastTone) => void };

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
  const toastIdRef = useRef(0);

  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolveDialogRef.current?.(false);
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
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <FeedbackContext.Provider value={{ confirm, notify }}>
      <TouchFeedback />
      {children}
      {dialog ? (
        <Modal title={dialog.title} description={dialog.description}
          icon={dialog.icon ?? "fa-circle-exclamation"} tone={dialog.tone ?? "primary"}
          role="alertdialog" onClose={() => finishDialog(false)}
          footer={<>
            <button className="ui-button ui-button--secondary" type="button" onClick={() => finishDialog(false)}>
              {dialog.cancelLabel ?? "Cancelar"}
            </button>
            <button className={dialog.tone === "danger" ? "ui-button ui-button--danger" : "ui-button"}
              type="button" onClick={() => finishDialog(true)}>{dialog.confirmLabel}</button>
          </>}
        />
      ) : null}
      {toast ? (
        <div key={toast.id} className={"feedback-toast feedback-toast--" + toast.tone}
          role={toast.tone === "error" ? "alert" : "status"} aria-live={toast.tone === "error" ? "assertive" : "polite"}>
          <span className="feedback-toast__icon" aria-hidden="true">
            <i className={"fa-solid " + (toast.tone === "success" ? "fa-check" : toast.tone === "error" ? "fa-xmark" : toast.tone === "warning" ? "fa-triangle-exclamation" : "fa-info")} />
          </span>
          <span>{toast.message}</span>
        </div>
      ) : null}
    </FeedbackContext.Provider>
  );
}