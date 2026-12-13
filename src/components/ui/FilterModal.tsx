import type { ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

type FilterModalProps = {
  description: string;
  onClose: () => void;
  onClear: () => void;
  onApply: () => void;
  children: ReactNode;
};

export function FilterModal({ description, onClose, onClear, onApply, children }: FilterModalProps) {
  return (
    <Modal
      title="Filtros"
      description={description}
      eyebrow="REFINE A LISTA"
      icon="fa-sliders"
      className="filter-modal"
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClear}>Limpar filtros</Button>
          <Button type="button" onClick={onApply}>Aplicar</Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
