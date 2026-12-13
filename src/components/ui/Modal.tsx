import { useEffect, useId, useRef, type ReactNode } from "react";

type ModalProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  icon?: string;
  tone?: "primary" | "danger" | "warning";
  role?: "dialog" | "alertdialog";
  className?: string;
  closeOnBackdrop?: boolean;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
};

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function Modal({
  title, description, eyebrow, icon = "fa-circle-info", tone = "primary",
  role = "dialog", className = "", closeOnBackdrop = true, onClose, children, footer,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    const frame = window.requestAnimationFrame(() => {
      const firstAction = dialog?.querySelector<HTMLElement>(".modal__footer button, .feedback-dialog__footer button");
      const firstControl = dialog?.querySelector<HTMLElement>(focusableSelector);
      (firstAction ?? firstControl ?? dialog)?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
        .filter(control => control.getClientRects().length > 0);
      if (!controls.length) { event.preventDefault(); dialog.focus(); return; }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (returnFocus?.isConnected) window.requestAnimationFrame(() => returnFocus.focus());
    };
  }, []);

  return (
    <div className="feedback-dialog-backdrop modal-backdrop" role="presentation"
      onMouseDown={event => { if (closeOnBackdrop && event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className={("feedback-dialog feedback-dialog--" + tone + " modal " + className).trim()}
        role={role} aria-modal="true" aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined} tabIndex={-1}>
        <header className="feedback-dialog__head modal__head">
          <span className="feedback-dialog__mark" aria-hidden="true"><i className={"fa-solid " + icon} /></span>
          <div className="feedback-dialog__copy">
            {eyebrow ? <span className="modal__eyebrow">{eyebrow}</span> : null}
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button className="feedback-dialog__close" type="button" onClick={onClose} aria-label="Fechar">
            <i className="fa-solid fa-xmark" />
          </button>
        </header>
        {children ? <div className="modal__body">{children}</div> : null}
        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </section>
    </div>
  );
}