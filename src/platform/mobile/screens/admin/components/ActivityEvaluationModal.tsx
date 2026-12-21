import type { Dispatch, FormEvent, SetStateAction } from "react";
import { useLanguage } from "../../../../../i18n/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { FormField } from "../../../../../components/ui/FormField";
import { Modal } from "../../../../../components/ui/Modal";
import {
  answerValuesMatch,
  formatAnswerValue,
  relationOne,
  toggleEvaluationResult,
} from "../../../../../features/shared/domain";
import type {
  ActivityDetail,
  ActivityItemEvaluationFeedback,
  ActivityResponseRow,
  EvaluationAttempt,
} from "../../../../../features/activities/data";

type ItemResult = "correct" | "needs_revision";

type ActivityEvaluationModalProps = {
  selected: ActivityResponseRow;
  selectedActivity: ActivityDetail | undefined;
  selectedEvaluation: EvaluationAttempt | null;
  studentName: string;
  onClose: () => void;
  currentResponseAnswers: Record<string, unknown>;
  previousResponseAnswers: Record<string, unknown>;
  previousItemFeedbackById: Map<string, ActivityItemEvaluationFeedback>;
  selectedItemFeedbackById: Map<string, ActivityItemEvaluationFeedback>;
  itemResults: Record<string, ItemResult>;
  setItemResults: Dispatch<SetStateAction<Record<string, ItemResult>>>;
  itemComments: Record<string, string>;
  setItemComments: Dispatch<SetStateAction<Record<string, string>>>;
  feedback: string;
  setFeedback: Dispatch<SetStateAction<string>>;
  onPublish: (event: FormEvent<HTMLFormElement>) => void;
  saving: boolean;
};

function parseMatchingAnswer(value: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.fromEntries(
        Object.entries(parsed).map(([key, answer]) => [key, String(answer ?? "")]),
      );
    }
  } catch {
    // The answer key has not been configured.
  }
  return {};
}

function formatExpectedAnswer(value: string): string {
  const matching = parseMatchingAnswer(value);
  return Object.keys(matching).length ? formatAnswerValue(matching) : value;
}

export function ActivityEvaluationModal({
  selected,
  selectedActivity,
  selectedEvaluation,
  studentName,
  onClose,
  currentResponseAnswers,
  previousResponseAnswers,
  previousItemFeedbackById,
  selectedItemFeedbackById,
  itemResults,
  setItemResults,
  itemComments,
  setItemComments,
  feedback,
  setFeedback,
  onPublish,
  saving,
}: ActivityEvaluationModalProps) {
  const { t } = useLanguage();

  return (
    <Modal
      title={studentName}
      description={(selectedActivity?.title ?? "Atividade") + " · Tentativa " + selected.attempt_number}
      eyebrow="CORREÇÃO INDIVIDUAL"
      icon="fa-clipboard-check"
      onClose={onClose}
      className="evaluation-modal"
    >
      <p>{selectedActivity?.instructions}</p>
      {selectedEvaluation && !selectedEvaluation.item_feedback.length ? (
        <div className="student-feedback">
          <strong>{t("Correção anterior")}</strong>
          <p>{t("Esta devolutiva foi publicada antes da correção por questão. O histórico geral foi preservado.")}</p>
          {selectedEvaluation.feedback ? <p>{selectedEvaluation.feedback}</p> : null}
        </div>
      ) : null}
      <div className="activity-answer-review">
        {(selectedActivity?.activity_items ?? []).map((item, index) => {
          const answer = currentResponseAnswers[item.id];
          const previousAnswer = previousResponseAnswers[item.id];
          const currentEvaluation = selectedItemFeedbackById.get(item.id);
          const previousItemFeedback = previousItemFeedbackById.get(item.id);
          const hasCurrentAnswer = Object.prototype.hasOwnProperty.call(currentResponseAnswers, item.id);
          const lockedCorrect = !selectedEvaluation && selected.attempt_number > 1
            && !hasCurrentAnswer && previousItemFeedback?.result === "correct";
          const displayedAnswer = hasCurrentAnswer ? answer : lockedCorrect ? previousAnswer : answer;
          return (
            <article className={lockedCorrect ? "student-answer student-answer--locked" : "student-answer student-answer--review"} key={item.id}>
              <span>PERGUNTA {index + 1}</span>
              <strong>{item.prompt}</strong>
              {item.context ? <small>{item.context}</small> : null}
              {item.answer_type === "multiple_choice" ? (
                <div className="teacher-answer-review__choices" aria-label={t("Alternativas, resposta do aluno e gabarito")}>
                  {(item.answer_options?.choices ?? []).map((choice, choiceIndex) => {
                    const isStudentChoice = answerValuesMatch(displayedAnswer, choice);
                    const isCorrectChoice = answerValuesMatch(relationOne(item.answer_key)?.expected_answer, choice);
                    const stateClass = isCorrectChoice ? "is-correct" : isStudentChoice ? "is-student-incorrect" : "";
                    return (
                      <div className={"teacher-answer-review__choice " + stateClass} key={choice}>
                        <span className="teacher-answer-review__choice-marker" aria-hidden="true">
                          {isCorrectChoice ? <i className="fa-solid fa-check" /> : isStudentChoice ? <i className="fa-solid fa-circle-dot" /> : choiceIndex + 1}
                        </span>
                        <span className="teacher-answer-review__choice-copy">{choice}</span>
                        <span className="teacher-answer-review__choice-labels">
                          {isStudentChoice ? <small className="is-student">{t("Sua resposta")}</small> : null}
                          {isCorrectChoice ? <small className="is-correct">{t("Resposta correta")}</small> : null}
                        </span>
                      </div>
                    );
                  })}
                  {!relationOne(item.answer_key)?.expected_answer
                    ? <small className="teacher-answer-review__missing-key">{t("Gabarito não cadastrado para esta questão.")}</small>
                    : null}
                </div>
              ) : item.answer_type === "matching" ? (
                <div className="teacher-answer-review__matching" aria-label={t("Associações respondidas e gabarito")}>
                  {(item.answer_options?.left_items ?? []).map(left => {
                    const studentMatch = displayedAnswer && typeof displayedAnswer === "object" && !Array.isArray(displayedAnswer)
                      ? String((displayedAnswer as Record<string, unknown>)[left] ?? "")
                      : "";
                    const expectedMatch = parseMatchingAnswer(relationOne(item.answer_key)?.expected_answer ?? "")[left] ?? "";
                    const hasExpectedMatch = Boolean(expectedMatch.trim());
                    const isMatchCorrect = hasExpectedMatch && answerValuesMatch(expectedMatch, studentMatch);
                    return (
                      <div className={"teacher-answer-review__match " + (isMatchCorrect ? "is-correct" : hasExpectedMatch ? "is-incorrect" : "")} key={left}>
                        <strong>{left}</strong>
                        <div className="teacher-answer-review__match-values">
                          <div>
                            <small>{t("Sua resposta")}</small>
                            <span>{studentMatch || t("Não respondido")}</span>
                          </div>
                          <div>
                            <small>{t("Resposta correta")}</small>
                            <span>{expectedMatch || t("Gabarito não cadastrado")}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="teacher-answer-review__text">
                  <div className="teacher-answer-review__text-value is-student">
                    <small>{t("Resposta do aluno")}</small>
                    <p>{displayedAnswer === undefined ? "Não respondido" : formatAnswerValue(displayedAnswer)}</p>
                  </div>
                  {relationOne(item.answer_key)?.expected_answer ? (
                    <div className="teacher-answer-review__text-value is-correct">
                      <small>{t("Resposta correta")}</small>
                      <p>{formatExpectedAnswer(relationOne(item.answer_key)?.expected_answer ?? "")}</p>
                    </div>
                  ) : null}
                </div>
              )}
              {selectedEvaluation ? (
                currentEvaluation ? (
                  <div className="activity-item-evaluation-result">
                    <span className={currentEvaluation.result === "correct" ? "status-pill status-pill--active" : "status-pill status-pill--warning"}>
                      {currentEvaluation.result === "correct" ? "Correto" : "Precisa revisar"}
                    </span>
                    {currentEvaluation.feedback ? <p>{currentEvaluation.feedback}</p> : null}
                  </div>
                ) : null
              ) : lockedCorrect ? (
                <div className="activity-item-evaluation-result">
                  <span className="status-pill status-pill--active">{t("Correto — resposta mantida")}</span>
                  {previousItemFeedback?.feedback ? <p>{previousItemFeedback.feedback}</p> : null}
                </div>
              ) : (
                <>
                  {previousItemFeedback?.result === "needs_revision" ? (
                    <div className="activity-item-prior-feedback">
                      <small>{t("Orientação da correção anterior")}</small>
                      <p>{previousItemFeedback.feedback || "Revise esta resposta e tente novamente."}</p>
                    </div>
                  ) : null}
                  <div className="activity-item-evaluation-controls" role="group" aria-label={"Correção da questão " + (index + 1)}>
                    <button
                      type="button"
                      className={itemResults[item.id] === "correct" ? "activity-item-evaluation-choice is-selected is-correct" : "activity-item-evaluation-choice"}
                      aria-pressed={itemResults[item.id] === "correct"}
                      onClick={() => setItemResults(old => toggleEvaluationResult(old, item.id, "correct"))}
                    >
                      <i className="fa-solid fa-check" aria-hidden="true" /> Correto
                    </button>
                    <button
                      type="button"
                      className={itemResults[item.id] === "needs_revision" ? "activity-item-evaluation-choice is-selected is-review" : "activity-item-evaluation-choice"}
                      aria-pressed={itemResults[item.id] === "needs_revision"}
                      onClick={() => setItemResults(old => toggleEvaluationResult(old, item.id, "needs_revision"))}
                    >
                      <i className="fa-solid fa-pen" aria-hidden="true" /> Precisa revisar
                    </button>
                  </div>
                  <FormField label="Comentário desta questão" htmlFor={"item-feedback-" + item.id} optional>
                    <textarea
                      id={"item-feedback-" + item.id}
                      rows={2}
                      value={itemComments[item.id] ?? ""}
                      onChange={event => setItemComments(old => ({ ...old, [item.id]: event.target.value }))}
                      maxLength={2000}
                      placeholder={t("Explique o que precisa ser ajustado ou reforce o acerto.")}
                    />
                  </FormField>
                </>
              )}
            </article>
          );
        })}
      </div>
      {selectedEvaluation ? (
        <div className="student-feedback">
          <strong>{t("Correção publicada")}</strong>
          <span className={selectedEvaluation.result === "correct" ? "status-pill status-pill--active" : "status-pill status-pill--warning"}>
            {selectedEvaluation.result === "correct" ? "Todas as questões corretas" : "Há questões para revisar"}
          </span>
          {selectedEvaluation.feedback ? <p>{selectedEvaluation.feedback}</p> : null}
          <small>Publicado em {new Date(selectedEvaluation.published_at ?? selectedEvaluation.created_at).toLocaleString("pt-BR")}</small>
        </div>
      ) : (
        <form className="evaluation-form" onSubmit={onPublish}>
          <FormField label="Observação geral para o aluno" htmlFor="evaluation-feedback" optional>
            <textarea
              id="evaluation-feedback"
              rows={3}
              value={feedback}
              onChange={event => setFeedback(event.target.value)}
              maxLength={2000}
              placeholder={t("Uma orientação geral para complementar os comentários de cada questão.")}
            />
          </FormField>
          <div className="evaluation-form__progress">
            {Object.keys(itemResults).filter(id => itemResults[id]).length} de {(selectedActivity?.activity_items ?? []).filter(item =>
              !(selected.attempt_number > 1 && !Object.prototype.hasOwnProperty.call(currentResponseAnswers, item.id)
                && previousItemFeedbackById.get(item.id)?.result === "correct")
            ).length} questões corrigidas
          </div>
          <div className="modal-actions">
            <Button
              type="submit"
              className="evaluation-form__submit"
              isLoading={saving}
              loadingLabel="Corrigindo..."
              disabled={(selectedActivity?.activity_items ?? []).some(item =>
                !(selected.attempt_number > 1 && !Object.prototype.hasOwnProperty.call(currentResponseAnswers, item.id)
                  && previousItemFeedbackById.get(item.id)?.result === "correct")
                && !itemResults[item.id]
              )}
            >
              {t("Corrigir atividade")}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
