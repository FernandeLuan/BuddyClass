import { useLanguage } from "../../../../../i18n/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { EmptyState } from "../../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../../components/ui/Skeletons";
import type { ClassAttendanceStatus, ClassSessionAttendanceSummary } from "../../../../../features/classes/data";

type AttendanceEligibleStudent = {
  enrollment_id: string;
  full_name: string;
};

type AttendancePanelProps = {
  session: ClassSessionAttendanceSummary | null;
  sessions: ClassSessionAttendanceSummary[];
  sessionsLoading: boolean;
  sessionsErrorMessage: string;
  attendanceLoading: boolean;
  attendanceSaving: boolean;
  attendanceError: string | null;
  eligibleStudents: AttendanceEligibleStudent[];
  statuses: Record<string, ClassAttendanceStatus>;
  markedCount: number;
  canSave: boolean;
  onOpen: (session: ClassSessionAttendanceSummary) => void;
  onClose: () => void;
  onStatusChange: (enrollmentId: string, status: ClassAttendanceStatus) => void;
  onSave: () => void;
};

export function AttendancePanel({
  session,
  sessions,
  sessionsLoading,
  sessionsErrorMessage,
  attendanceLoading,
  attendanceSaving,
  attendanceError,
  eligibleStudents,
  statuses,
  markedCount,
  canSave,
  onOpen,
  onClose,
  onStatusChange,
  onSave,
}: AttendancePanelProps) {
  const { t } = useLanguage();
  return (
<section className="class-detail-section class-attendance-section">
              <div className="class-detail-section__heading">
                <div>
                  <strong>{t("Registro de presença")}</strong>
                  <small>{t("Registre quem participou dos encontros para atualizar a ofensiva de cada aluno.")}</small>
                </div>
              </div>
              {session ? (
                <div className="class-attendance-editor">
                  <div className="class-attendance-editor__top">
                    <div>
                      <strong>{t("Chamada da aula")}</strong>
                      <small>{new Date(session.starts_at).toLocaleString("pt-BR",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"})} · {session.duration_minutes} {t("min")}</small>
                    </div>
                    <button type="button" className="class-attendance-editor__back" onClick={onClose} disabled={attendanceSaving}>
                      <i className="fa-solid fa-arrow-left" aria-hidden="true"/> {t("Voltar")}
                    </button>
                  </div>
                  {attendanceLoading ? <ListSkeleton rows={3}/> : attendanceError ? (
                    <p className="inline-error" role="alert">{attendanceError}</p>
                  ) : !eligibleStudents.length ? (
                    <EmptyState icon="fa-users" title={t("Nenhum aluno matriculado nesta aula")} description={t("Não havia alunos matriculados durante este encontro.")}/>
                  ) : (
                    <>
                      <div className="class-attendance-editor__progress">
                        <strong>{markedCount} {t("de")} {eligibleStudents.length} {t("marcados")}</strong>
                        <span>{Math.round(markedCount/eligibleStudents.length*100)}%</span>
                      </div>
                      <div className="class-attendance-roster">
                        {eligibleStudents.map(student=>{
                          const selected=statuses[student.enrollment_id];
                          return (
                            <article className="class-attendance-person" key={student.enrollment_id}>
                              <div className="class-attendance-person__identity">
                                <span className="class-roster-row__avatar">{student.full_name.slice(0,1).toUpperCase()}</span>
                                <strong>{student.full_name}</strong>
                              </div>
                              <div className="class-attendance-person__choices" role="group" aria-label={t("Presença de")+" "+student.full_name}>
                                <button type="button" className={"class-attendance-choice class-attendance-choice--present"+(selected==="present"?" is-selected":"")}
                                  aria-pressed={selected==="present"} disabled={attendanceSaving}
                                  onClick={()=>onStatusChange(student.enrollment_id,"present")}>
                                  <i className="fa-solid fa-check" aria-hidden="true"/><span>{t("Presente")}</span>
                                </button>
                                <button type="button" className={"class-attendance-choice class-attendance-choice--absent"+(selected==="absent"?" is-selected":"")}
                                  aria-pressed={selected==="absent"} disabled={attendanceSaving}
                                  onClick={()=>onStatusChange(student.enrollment_id,"absent")}>
                                  <i className="fa-solid fa-xmark" aria-hidden="true"/><span>{t("Ausente")}</span>
                                </button>
                                <button type="button" className={"class-attendance-choice class-attendance-choice--excused"+(selected==="excused"?" is-selected":"")}
                                  aria-pressed={selected==="excused"} disabled={attendanceSaving}
                                  onClick={()=>onStatusChange(student.enrollment_id,"excused")}>
                                  <i className="fa-solid fa-clipboard-check" aria-hidden="true"/><span>{t("Justificado")}</span>
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                      <div className="class-attendance-editor__footer">
                        <span>{t("Todos os alunos precisam ser marcados para salvar.")}</span>
                        <Button type="button" onClick={()=>void onSave()} isLoading={attendanceSaving}
                          loadingLabel={t("Salvando chamada...")} disabled={!canSave||attendanceLoading}>
                          <i className="fa-solid fa-clipboard-check" aria-hidden="true"/> {t("Salvar chamada")}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <>
                  {sessionsLoading ? <ListSkeleton rows={3}/> : sessionsErrorMessage ? (
                    <p className="inline-error" role="alert">{describeSupabaseError(t("Aulas anteriores"),sessionsErrorMessage,t)}</p>
                  ) : sessions.length ? (
                    <div className="class-attendance-session-list">
                      {sessions.map(session=>(
                        <article className="class-attendance-session-row" key={session.id}>
                          <span className="class-attendance-session-row__icon"><i className="fa-solid fa-calendar-check" aria-hidden="true"/></span>
                          <div className="class-attendance-session-row__copy">
                            <strong>{new Date(session.starts_at).toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"short"})} · {new Date(session.starts_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</strong>
                            <small>{session.duration_minutes} {t("min")} · {session.attendance_count>0?t("Chamada registrada"):t("Chamada pendente")}</small>
                          </div>
                          <Button type="button" variant={session.attendance_count>0?"secondary":"primary"}
                            onClick={()=>void onOpen(session)} disabled={attendanceSaving}>
                            {session.attendance_count>0?t("Editar chamada"):t("Registrar chamada")}
                          </Button>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <EmptyState icon="fa-clipboard-check" title={t("Nenhuma aula encerrada")}
                      description={t("As aulas aparecerão aqui depois do horário previsto. Você poderá registrar a presença de cada aluno.")}/>
                  )}
                </>
              )}
            </section>
              );
}
