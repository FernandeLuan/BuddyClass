import type { FormEventHandler, ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

type FormModalProps = {
  title: string;
  formId: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClose: () => void;
  isSaving: boolean;
  submitLabel: string;
  loadingLabel?: string;
  cancelLabel?: string;
  disabledSubmit?: boolean;
  description?: string;
  eyebrow?: string;
  icon?: string;
  tone?: "primary" | "danger" | "warning";
  className?: string;
  formClassName?: string;
  children: ReactNode;
};

export function FormModal({
  title, formId, onSubmit, onClose, isSaving, submitLabel,
  loadingLabel = "Salvando...", cancelLabel = "Cancelar", disabledSubmit = false,
  description, eyebrow, icon, tone, className, formClassName = "modal-form", children,
}: FormModalProps) {
  return (
    <Modal
      title={title} description={description} eyebrow={eyebrow} icon={icon}
      tone={tone} className={className} onClose={onClose} closeOnBackdrop={!isSaving}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSaving}>{cancelLabel}</Button>
          <Button type="submit" form={formId} isLoading={isSaving} loadingLabel={loadingLabel} disabled={disabledSubmit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} className={formClassName} onSubmit={onSubmit}>{children}</form>
    </Modal>
  );
}
