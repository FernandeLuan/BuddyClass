import { useEffect, useId, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../../i18n/LanguageProvider";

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
  const { t } = useLanguage();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const dragRef = useRef<{ pointerId: number; startY: number; offset: number } | null>(null);
  onCloseRef.current = onClose;

  function handleDragStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (window.matchMedia("(min-width: 761px)").matches || !event.isPrimary) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, offset: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDragMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const offset = Math.max(0, event.clientY - drag.startY);
    drag.offset = offset;
    if (offset > 1) {
      dialogRef.current?.classList.add("is-dragging");
      dialogRef.current?.style.setProperty("--sheet-drag-y", offset + "px");
    }
  }

  function finishDrag(event: ReactPointerEvent<HTMLDivElement>, allowDismiss: boolean) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const shouldDismiss = allowDismiss && drag.offset >= 88;
    dialogRef.current?.classList.remove("is-dragging");
    dialogRef.current?.style.removeProperty("--sheet-drag-y");
    if (shouldDismiss) onCloseRef.current();
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    const frame = window.requestAnimationFrame(() => {
      const firstAction = dialog?.querySelector<HTMLElement>(".modal__footer button");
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

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="feedback-dialog-backdrop modal-backdrop" role="presentation"
      onMouseDown={event => { if (closeOnBackdrop && event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className={("feedback-dialog feedback-dialog--" + tone + " modal " + className).trim()}
        role={role} aria-modal="true" aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined} tabIndex={-1}>
        <div
          className="modal__drag-handle"
          aria-hidden="true"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={(event) => finishDrag(event, true)}
          onPointerCancel={(event) => finishDrag(event, false)}
        >
          <span className="modal__drag-indicator" />
        </div>
        <header className="feedback-dialog__head modal__head">
          <span className="feedback-dialog__mark" aria-hidden="true"><i className={"fa-solid " + icon} /></span>
          <div className="feedback-dialog__copy">
            {eyebrow ? <span className="modal__eyebrow">{t(eyebrow)}</span> : null}
            <h2 id={titleId}>{t(title)}</h2>
            {description ? <p id={descriptionId}>{t(description)}</p> : null}
          </div>
          <button className="feedback-dialog__close" type="button" onClick={onClose} aria-label={t("Fechar")}>
            <i className="fa-solid fa-xmark" />
          </button>
        </header>
        {children ? <div className="modal__body">{children}</div> : null}
        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </section>
    </div>,
    document.body,
  );
}