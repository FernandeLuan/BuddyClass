import { useState, type FormEvent } from "react";
import { useLanguage } from "../../../../../i18n/LanguageProvider";
import { Button } from "../../../../../components/ui/Button";
import { invalidateCachedQueries } from "../../../../../lib/queryCache";
import { describeSupabaseError } from "../../../../../lib/supabaseError";
import { formatAnswerValue, parseAnswerMap } from "../../../../../features/shared/domain";
import { submitStudentActivityResponse } from "../../../../../features/students/learning";
import type {
  StudentLearningActivity as Activity,
  StudentLearningEvaluation as Evaluation,
  StudentLearningItem as Item,
  StudentLearningResponse as Response,
} from "../../../../../features/students/learning";

function resultLabel(result:string){return result==="correct"?"Correto":"Precisa revisar"}

export function StudentActivity({ activity,unitNumber,enrollmentId,items,responses,evaluations,onSubmitted,onOpen,detailOnly=false,completedCompact=false}:{ 
  activity:Activity;unitNumber:number;enrollmentId:string;items:Item[];responses:Response[];evaluations:Evaluation[];onSubmitted:()=>void;onOpen:()=>void;detailOnly?:boolean;completedCompact?:boolean;
}){
  const { t, language } = useLanguage();
  const locale = language === "en" ? "en-US" : "pt-BR";
  const attempts=responses
    .filter(response=>response.activity_id===activity.id&&response.enrollment_id===enrollmentId)
    .sort((a,b)=>a.attempt_number-b.attempt_number);
  const last=attempts[attempts.length-1];
  const lastEvaluation=last?evaluations.find(evaluation=>evaluation.response_id===last.id):undefined;
  const unitMatch=activity.title.match(/^(Unit\s+\d+)\b/i);
  const unitLabel=unitMatch?.[1]??("Unit "+unitNumber);
  const activityDescriptor=activity.title.replace(/^Unit\s+\d+\s*[—–-]\s*/i,"").trim();
  const instructionPreview=activity.instructions.trim().split(/\r?\n/)[0]?.slice(0,100)??"";
  const activityStatus=t(completedCompact?"Concluída":lastEvaluation
    ? resultLabel(lastEvaluation.result)
    : last?"Aguardando correção":"Nova");
  const activityStatusClass=lastEvaluation
    ? lastEvaluation.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"
    : "status-pill";

  const currentAttempt=last?last.attempt_number+1:1;
  const currentAnswers=last?parseAnswerMap(last.response_text):{};
  function latestPreviousAnswer(itemId:string):unknown{
    for(let index=attempts.length-2;index>=0;index--){
      const attemptAnswers=parseAnswerMap(attempts[index].response_text);
      if(Object.prototype.hasOwnProperty.call(attemptAnswers,itemId))return attemptAnswers[itemId];
    }
    return undefined;
  }
  const feedbackByItem=new Map((lastEvaluation?.item_feedback??[]).map(feedback=>[feedback.activity_item_id,feedback]));
  const previousAttempt=attempts.length>1?attempts[attempts.length-2]:undefined;
  const previousEvaluation=previousAttempt
    ? evaluations.find(evaluation=>evaluation.response_id===previousAttempt.id)
    : undefined;
  const previousFeedbackByItem=new Map((previousEvaluation?.item_feedback??[]).map(feedback=>[feedback.activity_item_id,feedback]));
  const hasItemFeedback=Boolean(lastEvaluation?.item_feedback.length);
  const itemsToAnswer=!last?items:items.filter(item=>{
    if(Object.prototype.hasOwnProperty.call(currentAnswers,item.id)){
      return feedbackByItem.get(item.id)?.result==="needs_revision";
    }
    return previousFeedbackByItem.get(item.id)?.result!=="correct";
  });
  const canSubmit=items.length>0&&attempts.length<3&&(!last||Boolean(lastEvaluation)&&itemsToAnswer.length>0);
  const [answers,setAnswers]=useState<Record<string,string|Record<string,string>>>({});
  const [sending,setSending]=useState(false);
  const [error,setError]=useState("");

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!itemsToAnswer.length)return;
    const unanswered=itemsToAnswer.some(item=>{
      const value=answers[item.id];
      if(item.answer_type==="matching"){
        const mapping:Record<string,string>=value&&typeof value==="object"?value:{};
        return !(item.answer_options.left_items??[]).length
          || (item.answer_options.left_items??[]).some(left=>!mapping[left]?.trim());
      }
      return typeof value!=="string"||!value.trim();
    });
    if(unanswered){setError(t("Responda todos os itens que precisam de revisão antes de enviar."));return}
    const responseText=JSON.stringify(Object.fromEntries(itemsToAnswer.map(item=>[item.id,answers[item.id]])));
    if(responseText.length>12000){setError(t("As respostas ultrapassaram o limite permitido."));return}
    setSending(true);setError("");
    try{
      await submitStudentActivityResponse(enrollmentId,activity.id,responseText);
      setAnswers({});
      invalidateCachedQueries("home:dashboard:");
      invalidateCachedQueries("student:learning:");
      invalidateCachedQueries("student:dashboard-context:");
      onSubmitted();
    }catch(cause){setError(describeSupabaseError(t("Envio da atividade"),cause,t))}
    finally{setSending(false)}
  }

  function renderAnswerControl(item:Item){
    const answer=answers[item.id];
    const answerId=`answer-${activity.id}-${item.id}`;
    const matchingAnswer:Record<string,string>=answer&&typeof answer==="object"?answer:{};
    if(item.answer_type==="multiple_choice"){
      return <div className="student-question__choices" role="radiogroup" aria-label={t("Alternativas da questão")}>
        {(item.answer_options.choices??[]).map(choice=><label className="student-question__choice" key={choice}>
          <input type="radio" name={answerId} value={choice} checked={answer===choice} onChange={()=>setAnswers(old=>({...old,[item.id]:choice}))} required/>
          <span>{choice}</span>
        </label>)}
      </div>;
    }
    if(item.answer_type==="matching"){
      return <div className="student-question__matching">
        {(item.answer_options.left_items??[]).map(left=><label className="student-question__match-row" key={left}>
          <span>{left}</span>
          <select aria-label={t("Correspondência para")+" "+left} value={matchingAnswer[left]??""}
            onChange={event=>setAnswers(old=>({...old,[item.id]:{...(typeof old[item.id]==="object"?old[item.id] as Record<string,string>:{}),[left]:event.target.value}}))} required>
            <option value="">{t("Selecione")}</option>
            {(item.answer_options.right_items??[]).map(option=><option key={option} value={option}>{option}</option>)}
          </select>
        </label>)}
      </div>;
    }
    if(item.answer_type==="fill_blank"){
      return <input id={answerId} className="student-question__short-answer"
        value={typeof answer==="string"?answer:""}
        onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))}
        maxLength={4000} required spellCheck placeholder={t("Complete a frase...")}/>;
    }
    return <textarea id={answerId} value={typeof answer==="string"?answer:""}
      onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))}
      maxLength={4000} required rows={3} spellCheck placeholder={t("Escreva sua resposta aqui...")}/>;
  }

  // The language provider keeps document.documentElement.lang in sync with the selected UI locale.
  const activityContent = (
<article id={`student-activity-${activity.id}-${enrollmentId}`} className="student-activity-card" tabIndex={-1}>
  <p>{activity.instructions}</p>
{activity.due_at?<small className="activity-deadline">{t("Prazo:")} {new Date(activity.due_at).toLocaleString(locale)}</small>:null}
{lastEvaluation?.feedback?<div className="student-feedback"><strong>{t("Orientação geral do professor")}</strong><p>{lastEvaluation.feedback}</p><small>{t("Enviado em")} {new Date(lastEvaluation.published_at).toLocaleString(locale)}</small></div>:null}
{last&&!lastEvaluation?<div className="student-waiting">{t("Sua resposta foi enviada. O professor ainda está corrigindo.")}</div>:null}

{hasItemFeedback?<section className="student-question-feedback-list" aria-label={t("Correção por questão")}>
  <div className="student-question-feedback-list__heading">
    <strong>{t("Correção das questões")}</strong>
    <small>{t("O professor indicou o resultado de cada item.")}</small>
  </div>
  {items.map((item,index)=>{
    const itemFeedback=feedbackByItem.get(item.id);
    if(!itemFeedback)return null;
    const answer=Object.prototype.hasOwnProperty.call(currentAnswers,item.id)?currentAnswers[item.id]:latestPreviousAnswer(item.id);
    return <article className="student-question-feedback" key={item.id}>
      <div className="student-question-feedback__top">
        <strong>{index+1}. {item.prompt}</strong>
        <span className={itemFeedback.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"}>
          {itemFeedback.result==="correct"?"Correto":"Precisa revisar"}
        </span>
      </div>
      {item.context?<small className="student-question__hint">{item.context}</small>:null}
      {answer!==undefined?<p><b>{t("Sua resposta:")}</b> {formatAnswerValue(answer)}</p>:null}
      {itemFeedback.feedback?<p className="student-question-feedback__comment">{itemFeedback.feedback}</p>:null}
    </article>;
  })}
</section>:null}

{attempts.length>=3&&lastEvaluation&&itemsToAnswer.length>0?<p className="student-waiting">{t("Você já utilizou as três tentativas desta atividade. Revise os comentários do professor.")}</p>:null}
{canSubmit?<form className="student-activity-form" onSubmit={submit}>
  <div className="student-attempt-label">
    {t("Tentativa")} {currentAttempt} {t("de")} 3
    {hasItemFeedback?<small> · {t("Somente as questões marcadas para revisão")}</small>:null}
  </div>
  {itemsToAnswer.map(item=>{
    const index=items.findIndex(candidate=>candidate.id===item.id);
    const previousFeedback=feedbackByItem.get(item.id);
    const previousAnswer=Object.prototype.hasOwnProperty.call(currentAnswers,item.id)?currentAnswers[item.id]:latestPreviousAnswer(item.id);
    return <div className="student-question" key={item.id}>
      <label className="student-question__prompt" htmlFor={item.answer_type==="matching"||item.answer_type==="multiple_choice"?undefined:`answer-${activity.id}-${item.id}`}>
        <span>{index+1}. </span>{item.prompt}
      </label>
      {item.context?<small className="student-question__hint">{item.context}</small>:null}
      {previousFeedback?.feedback?<div className="student-question-prior-note">
        <small>{t("Comentário do professor")}</small>
        <p>{previousFeedback.feedback}</p>
      </div>:null}
      {previousAnswer!==undefined?<p className="student-question__previous-answer"><b>{t("Resposta anterior:")}</b> {formatAnswerValue(previousAnswer)}</p>:null}
      {renderAnswerControl(item)}
    </div>;
  })}
  {error?<p className="inline-error" role="alert">{error}</p>:null}
  <Button type="submit" isLoading={sending} loadingLabel={t("Enviando...")} disabled={!itemsToAnswer.length}>{t("Enviar revisão")}</Button>
</form>:null}
{attempts.length>0?<details className="student-attempt-history"><summary>{t("Histórico de tentativas")} ({attempts.length})</summary>{attempts.map(attempt=><div key={attempt.id}><strong>{t("Tentativa")} {attempt.attempt_number}</strong><small>{new Date(attempt.submitted_at).toLocaleString(locale)}</small></div>)}</details>:null}
</article>
  );

  if(detailOnly) return activityContent;

  return (
    <button type="button" className={"student-activity-item__summary"+(completedCompact?" student-activity-item__summary--completed":"")} onClick={onOpen}
      aria-label={unitLabel+" — "+activityDescriptor+" — "+activityStatus}>
      <span className="student-activity-item__copy">
        <strong>{unitLabel} · {activityDescriptor}</strong>
        {completedCompact?<small>{t("Unidade concluída")}</small>:instructionPreview?<small className="student-activity-item__instruction">{instructionPreview}</small>:null}
      </span>
      <span className={activityStatusClass}>{activityStatus}</span>
      <i className="fa-solid fa-chevron-right student-activity-item__chevron" aria-hidden="true"/>
    </button>
  );
}
