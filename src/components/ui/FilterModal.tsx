import type { ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";
import { useLanguage } from "../../i18n/LanguageProvider";

type FilterModalProps = {
  description: string;
  onClose: () => void;
  onClear: () => void;
  onApply: () => void;
  children: ReactNode;
};

export function FilterModal({ description, onClose, onClear, onApply, children }: FilterModalProps) {
  const { t } = useLanguage();
  return (
    <Modal
      title={t("Filtros")}
      description={t(description)}
      icon="fa-sliders"
      className="filter-modal"
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClear}>{t("Limpar filtros")}</Button>
          <Button type="button" onClick={onApply}>{t("Aplicar")}</Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
