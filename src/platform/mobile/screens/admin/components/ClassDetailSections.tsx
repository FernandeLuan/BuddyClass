import { useLanguage } from "../../../../../i18n/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { EmptyState } from "../../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../../components/ui/Skeletons";
import type { ClassRecurrenceRow, ClassRow } from "../../../../../features/classes/data";

export function classStatusLabel(status: string) {
  if (status === "active") return "Ativa";
  if (status === "paused") return "Pausada";
  if (status === "ended") return "Encerrada";
  return "Planejada";
}

export const CLASS_WEEKDAYS = [
  { value: 1, label: "Segunda", short: "S" },
  { value: 2, label: "Terça", short: "T" },
  { value: 3, label: "Quarta", short: "Q" },
  { value: 4, label: "Quinta", short: "Q" },
  { value: 5, label: "Sexta", short: "S" },
  { value: 6, label: "Sábado", short: "S" },
  { value: 0, label: "Domingo", short: "D" },
] as const;

export function dateInputValue(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function formatClassDate(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString("pt-BR");
}

export function classWeekdayLabel(value: number) {
  return CLASS_WEEKDAYS.find(day => day.value === value)?.label ?? "Dia não identificado";
}


type ClassScheduleListProps = {
  recurrences: ClassRecurrenceRow[];
  loading: boolean;
  cancellingId: string | null;
  saving: boolean;
  weekdayLabel: (weekday: number) => string;
  formatDate: (value: string) => string;
  onAdd: () => void;
  onEdit: (rule: ClassRecurrenceRow) => void;
  onRemove: (rule: ClassRecurrenceRow) => void;
};

export function ClassScheduleList({
  recurrences,
  loading,
  cancellingId,
  saving,
  weekdayLabel,
  formatDate,
  onAdd,
  onEdit,
  onRemove,
}: ClassScheduleListProps) {
  const { t } = useLanguage();

  return (
    <section className="class-detail-section class-schedule-section">
      <div className="class-detail-section__heading class-detail-section__heading--action">
        <div>
          <strong>{t("Horários de aula")}</strong>
          <small>{t("Defina os dias e horários recorrentes desta turma.")}</small>
        </div>
        <Button type="button" variant="ghost" className="class-add-student-icon"
          onClick={onAdd}
          aria-label={t("Adicionar horário recorrente")}
          title={t("Adicionar horário recorrente")}>
          <i className="fa-solid fa-calendar-plus" aria-hidden="true"/>
        </Button>
      </div>
      {loading ? <ListSkeleton rows={2}/> : recurrences.length ? (
        <div className="class-schedule-list">
          {recurrences.map(rule => (
            <article className="class-schedule-row" key={rule.id}>
              <span className="class-schedule-row__icon"><i className="fa-solid fa-calendar-days" aria-hidden="true"/></span>
              <div className="class-schedule-row__copy">
                <strong>{t(weekdayLabel(rule.weekday))} · {rule.local_time.slice(0,5)}</strong>
                <small>{rule.duration_minutes} min · {formatDate(rule.starts_on)} {t("até")} {rule.ends_on ? formatDate(rule.ends_on) : t("sem data final")}</small>
                {rule.meet_url
                  ? <a href={rule.meet_url} target="_blank" rel="noreferrer">{t("Abrir Meet")}</a>
                  : <small>{t("Sem link do Meet")}</small>}
              </div>
              <div className="class-schedule-row__actions">
                <button type="button" className="class-schedule-row__edit"
                  aria-label={t("Editar horário de") + " " + weekdayLabel(rule.weekday)}
                  title={t("Editar horário")} disabled={cancellingId !== null || saving}
                  onClick={() => onEdit(rule)}>
                  <i className="fa-solid fa-pen" aria-hidden="true"/>
                </button>
                <button type="button" className="class-schedule-row__remove"
                  aria-label={t("Remover horário de") + " " + weekdayLabel(rule.weekday) + " às " + rule.local_time.slice(0,5)}
                  title={t("Remover horário")} disabled={cancellingId !== null || saving}
                  onClick={() => onRemove(rule)}>
                  {cancellingId === rule.id
                    ? <i className="fa-solid fa-spinner fa-spin" aria-hidden="true"/>
                    : <i className="fa-solid fa-xmark" aria-hidden="true"/>}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState icon="fa-calendar-plus" title={t("Nenhum horário recorrente")}
          description={t("Cadastre aqui os dias fixos e o horário semanal da turma. A agenda geral ficará para encontros avulsos.")}/>
      )}
    </section>
  );
}

type ClassMaterialsCardProps = {
  classRow: Pick<ClassRow, "auxiliary_content_title" | "auxiliary_content_url">;
  onEdit: () => void;
};

export function ClassMaterialsCard({ classRow, onEdit }: ClassMaterialsCardProps) {
  const { t } = useLanguage();
  return (
    <section className="class-detail-section class-lesson-materials-admin">
      <div className="class-detail-section__heading class-detail-section__heading--action">
        <div>
          <strong>{t("Materiais das aulas")}</strong>
          <small>{t("Disponibilize a pasta do Google Drive para os alunos desta turma.")}</small>
        </div>
        <Button type="button" variant="ghost" className="class-add-student-icon"
          onClick={onEdit}
          aria-label={t(classRow.auxiliary_content_url ? "Editar materiais das aulas" : "Adicionar materiais das aulas")}
          title={t(classRow.auxiliary_content_url ? "Editar materiais das aulas" : "Adicionar materiais das aulas")}>
          <i className={"fa-solid " + (classRow.auxiliary_content_url ? "fa-pen" : "fa-plus")} aria-hidden="true"/>
        </Button>
      </div>
      {classRow.auxiliary_content_url ? (
        <div className="class-lesson-materials-admin__configured">
          <span className="class-lesson-materials-admin__icon"><i className="fa-brands fa-google-drive" aria-hidden="true"/></span>
          <div>
            <strong>{classRow.auxiliary_content_title || t("Pasta de materiais")}</strong>
            <small>{t("Link compartilhado com os alunos matriculados nesta turma.")}</small>
            <a href={classRow.auxiliary_content_url} target="_blank" rel="noopener noreferrer">
              {t("Abrir pasta no Google Drive")} <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"/>
            </a>
          </div>
        </div>
      ) : <p className="class-detail-empty">{t("Nenhuma pasta de materiais cadastrada. Adicione o link da pasta do Google Drive para disponibilizá-la aos alunos.")}</p>}
    </section>
  );
}

type ClassStatusPanelProps = {
  classRow: Pick<ClassRow, "status">;
  saving: boolean;
  statusLabel: (status: string) => string;
  onEdit: () => void;
  onDelete: () => void;
};

export function ClassStatusPanel({ classRow, saving, statusLabel, onEdit, onDelete }: ClassStatusPanelProps) {
  const { t } = useLanguage();
  return (
    <section className="class-status-panel">
      <div className="class-status-panel__heading">
        <div>
          <strong>{t("Situação da turma")}</strong>
          <small>{t("Altere o status sem precisar procurar o menu geral de ações.")}</small>
        </div>
        <Button type="button" variant="ghost" className="class-add-student-icon"
          onClick={onEdit}
          aria-label={t("Editar situação da turma")}
          title={t("Editar situação da turma")}>
          <i className="fa-solid fa-pen" aria-hidden="true"/>
        </Button>
        <Button type="button" variant="ghost" className="class-add-student-icon class-add-student-icon--danger"
          onClick={onDelete}
          disabled={saving}
          aria-label={t("Excluir turma")}
          title={t("Excluir turma")}>
          <i className="fa-solid fa-trash" aria-hidden="true"/>
        </Button>
      </div>
      <div className="class-status-panel__value">
        <span className={"status-pill status-pill--" + classRow.status}>{t(statusLabel(classRow.status))}</span>
      </div>
    </section>
  );
}
