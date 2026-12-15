import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { getStudentCalendarSessions, getStudentLearningData, submitStudentActivityResponse } from "../../../../features/students/learning";
import type {
  StudentLearningActivity as Activity,
  StudentLearningData as LearningData,
  StudentLearningEvaluation as Evaluation,
  StudentLearningItem as Item,
  StudentLearningResponse as Response,
} from "../../../../features/students/learning";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { StudentFinancePage } from "./StudentFinancePage";
import { MonthCalendar, localDateKey, type CalendarSession } from "../../../../components/ui/MonthCalendar";
import type { StudentPage } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery, invalidateCachedQueries } from "../../../../lib/queryCache";
import { calculateModuleProgress, formatAnswerValue, parseAnswerMap } from "../../../../features/shared/domain";

type StudentHomePageProps={fullName:string;userId:string;section:StudentPage;focusEvaluationId:string|null;focusActivityId:string|null};

function resultLabel(result:string){return result==="correct"?"Correto":"Precisa revisar"}

function StudentActivity({activity,enrollmentId,items,responses,evaluations,onSubmitted}:{ 
  activity:Activity;enrollmentId:string;items:Item[];responses:Response[];evaluations:Evaluation[];onSubmitted:()=>void;
}){
  const attempts=responses
    .filter(response=>response.activity_id===activity.id&&response.enrollment_id===enrollmentId)
    .sort((a,b)=>a.attempt_number-b.attempt_number);
  const last=attempts[attempts.length-1];
  const lastEvaluation=last?evaluations.find(evaluation=>evaluation.response_id===last.id):undefined;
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
  const hasItemFeedback=Boolean(lastEvaluation?.item_feedback.length);
  const itemsToAnswer=!last?items:hasItemFeedback
    ? items.filter(item=>feedbackByItem.get(item.id)?.result==="needs_revision")
    : lastEvaluation?items:[];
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
    if(unanswered){setError("Responda todos os itens que precisam de revisão antes de enviar.");return}
    const responseText=JSON.stringify(Object.fromEntries(itemsToAnswer.map(item=>[item.id,answers[item.id]])));
    if(responseText.length>12000){setError("As respostas ultrapassaram o limite permitido.");return}
    setSending(true);setError("");
    try{
      await submitStudentActivityResponse(enrollmentId,activity.id,responseText);
      setAnswers({});
      invalidateCachedQueries("home:dashboard:");
      invalidateCachedQueries("student:learning:");
      onSubmitted();
    }catch(cause){setError(describeSupabaseError("Envio da atividade",cause))}
    finally{setSending(false)}
  }

  function renderAnswerControl(item:Item){
    const answer=answers[item.id];
    const answerId=`answer-${activity.id}-${item.id}`;
    const matchingAnswer:Record<string,string>=answer&&typeof answer==="object"?answer:{};
    if(item.answer_type==="multiple_choice"){
      return <div className="student-question__choices" role="radiogroup" aria-label={"Alternativas da questão"}>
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
          <select aria-label={"Correspondência para "+left} value={matchingAnswer[left]??""}
            onChange={event=>setAnswers(old=>({...old,[item.id]:{...(typeof old[item.id]==="object"?old[item.id] as Record<string,string>:{}),[left]:event.target.value}}))} required>
            <option value="">Selecione</option>
            {(item.answer_options.right_items??[]).map(option=><option key={option} value={option}>{option}</option>)}
          </select>
        </label>)}
      </div>;
    }
    if(item.answer_type==="fill_blank"){
      return <input id={answerId} className="student-question__short-answer"
        value={typeof answer==="string"?answer:""}
        onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))}
        maxLength={4000} required spellCheck placeholder="Complete the sentence..."/>;
    }
    return <textarea id={answerId} value={typeof answer==="string"?answer:""}
      onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))}
      maxLength={4000} required rows={3} spellCheck placeholder="Write your answer here..."/>;
  }

  return <article id={`student-activity-${activity.id}-${enrollmentId}`} className="student-activity-card" tabIndex={-1}>
    <div className="student-activity-card__heading">
      <div><span className="section-heading__eyebrow">ATIVIDADE</span><h3>{activity.title}</h3></div>
      {lastEvaluation?<span className={lastEvaluation.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"}>{resultLabel(lastEvaluation.result)}</span>:last?<span className="status-pill">Aguardando correção</span>:<span className="status-pill">Nova</span>}
    </div>
    <p>{activity.instructions}</p>
    {activity.due_at?<small className="activity-deadline">Prazo: {new Date(activity.due_at).toLocaleString("pt-BR")}</small>:null}
    {lastEvaluation?.feedback?<div className="student-feedback"><strong>Orientação geral do professor</strong><p>{lastEvaluation.feedback}</p><small>Enviado em {new Date(lastEvaluation.published_at).toLocaleString("pt-BR")}</small></div>:null}
    {last&&!lastEvaluation?<div className="student-waiting">Sua resposta foi enviada. O professor ainda está corrigindo.</div>:null}

    {hasItemFeedback?<section className="student-question-feedback-list" aria-label="Correção por questão">
      <div className="student-question-feedback-list__heading">
        <strong>Correção das questões</strong>
        <small>O professor indicou o resultado de cada item.</small>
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
          {answer!==undefined?<p><b>Sua resposta:</b> {formatAnswerValue(answer)}</p>:null}
          {itemFeedback.feedback?<p className="student-question-feedback__comment">{itemFeedback.feedback}</p>:null}
        </article>;
      })}
    </section>:null}

    {attempts.length>=3&&lastEvaluation&&itemsToAnswer.length>0?<p className="student-waiting">Você já utilizou as três tentativas desta atividade. Revise os comentários do professor.</p>:null}
    {canSubmit?<form className="student-activity-form" onSubmit={submit}>
      <div className="student-attempt-label">
        Tentativa {currentAttempt} de 3
        {hasItemFeedback?<small> · Somente as questões marcadas para revisão</small>:null}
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
            <small>Comentário do professor</small>
            <p>{previousFeedback.feedback}</p>
          </div>:null}
          {previousAnswer!==undefined?<p className="student-question__previous-answer"><b>Resposta anterior:</b> {formatAnswerValue(previousAnswer)}</p>:null}
          {renderAnswerControl(item)}
        </div>;
      })}
      {error?<p className="inline-error" role="alert">{error}</p>:null}
      <Button type="submit" isLoading={sending} loadingLabel="Enviando..." disabled={!itemsToAnswer.length}>Enviar revisão</Button>
    </form>:null}
    {attempts.length>0?<details className="student-attempt-history"><summary>Histórico de tentativas ({attempts.length})</summary>{attempts.map(attempt=><div key={attempt.id}><strong>Tentativa {attempt.attempt_number}</strong><small>{new Date(attempt.submitted_at).toLocaleString("pt-BR")}</small></div>)}</details>:null}
  </article>;
}

export function StudentAreaPage({fullName,userId,section,focusEvaluationId,focusActivityId}:StudentHomePageProps){
  const {data,isLoading,error,refetch}=useCachedQuery<LearningData>(
    "student:learning:"+userId,
    ()=>getStudentLearningData(userId),
    30000,
  );
    const visibleActivities=useMemo(()=>data?.activities??[],[data?.activities]);
  const moduleCards=useMemo(()=>{
    if(!data)return [];
    return data.modules.map(module=>{
      const moduleActivities=visibleActivities.filter(activity=>activity.module_id===module.id);
      const entries=moduleActivities.flatMap(activity=>data.enrollments
        .filter(enrollment=>data.moduleReleases.some(release=>release.activity_id===activity.id&&release.class_id===enrollment.class_id))
        .map(enrollment=>({activity,enrollmentId:enrollment.id})));
      const moduleActivityIds=new Set(moduleActivities.map(activity=>activity.id));
      const completedIds=new Set(data.responses
        .filter(response=>moduleActivityIds.has(response.activity_id))
        .map(response=>response.activity_id));
      const rawTotal=data.moduleTotals.find(total=>total.module_id===module.id)?.total_activities??moduleActivities.length;
      const progress=calculateModuleProgress(rawTotal,completedIds.size);
      return {module,entries,progress,availableCount:new Set(entries.map(entry=>entry.activity.id)).size};
    });
  },[data,visibleActivities]);
  const publishedResponseIds=useMemo(
    ()=>new Set((data?.evaluations??[]).map(evaluation=>evaluation.response_id)),
    [data?.evaluations],
  );
  const pendingCorrections=(data?.responses??[]).filter(response=>!publishedResponseIds.has(response.id)).length;
  const publishedFeedback=(data?.evaluations??[]).length;
  const firstName=fullName.trim().split(/\s+/)[0]||"Aluno";
  const handledFocusId=useRef<string|null>(null);
  const handledActivityFocusId=useRef<string|null>(null);

  const enrolledClassIds=useMemo(
    ()=>Array.from(new Set((data?.enrollments??[]).map(enrollment=>enrollment.class_id))).sort(),
    [data?.enrollments],
  );
  const [calendarMonth,setCalendarMonth]=useState(()=>{
    const now=new Date();
    return new Date(now.getFullYear(),now.getMonth(),1);
  });
  const [selectedDate,setSelectedDate]=useState(()=>localDateKey(new Date()));
  const monthKey=calendarMonth.getFullYear()+"-"+String(calendarMonth.getMonth()+1).padStart(2,"0");
  const {
    data:calendarSessions=[],
    isLoading:calendarLoading,
    error:calendarError,
  }=useCachedQuery<CalendarSession[]>(
    "student:calendar:"+userId+":"+monthKey+":"+enrolledClassIds.join(","),
    () => getStudentCalendarSessions(enrolledClassIds, calendarMonth),
    60_000,
  );

  const selectedSessions=calendarSessions.filter(session=>localDateKey(new Date(session.starts_at))===selectedDate);
  const selectedDateLabel=new Date(selectedDate+"T12:00:00").toLocaleDateString("pt-BR",{
    weekday:"long",day:"numeric",month:"long",
  });
  const calendarLoadError=calendarError?describeSupabaseError("Calendário de aulas",calendarError):"";

  useEffect(()=>{
    if(section!=="Atividades"||!focusEvaluationId||!data||handledFocusId.current===focusEvaluationId)return;
    const evaluation=data.evaluations.find(item=>item.id===focusEvaluationId);
    const response=evaluation?data.responses.find(item=>item.id===evaluation.response_id):undefined;
    if(!response)return;
    handledFocusId.current=focusEvaluationId;
    const timeoutId=window.setTimeout(()=>{
      const target=document.getElementById("student-activity-"+response.activity_id+"-"+response.enrollment_id);
      target?.scrollIntoView({behavior:"smooth",block:"center"});
      target?.focus({preventScroll:true});
    },100);
    return ()=>window.clearTimeout(timeoutId);
  },[section,focusEvaluationId,data]);

  useEffect(()=>{
    if(section!=="Atividades"||!focusActivityId||!data||handledActivityFocusId.current===focusActivityId)return;
    if(!visibleActivities.some(activity=>activity.id===focusActivityId))return;
    handledActivityFocusId.current=focusActivityId;
    const timeoutId=window.setTimeout(()=>{
      const targets=Array.from(document.querySelectorAll<HTMLElement>('[id^="student-activity-'+focusActivityId+'-"]'));
      const target=targets[0];
      const moduleCard=target?.closest("details.student-module-card") as HTMLDetailsElement|null|undefined;
      if(moduleCard)moduleCard.open=true;
      target?.scrollIntoView({behavior:"smooth",block:"center"});
      target?.focus({preventScroll:true});
    },140);
    return ()=>window.clearTimeout(timeoutId);
  },[section,focusActivityId,data,visibleActivities]);

  function changeCalendarMonth(nextMonth:Date){
    setCalendarMonth(new Date(nextMonth.getFullYear(),nextMonth.getMonth(),1));
  }
  function formatTime(value:string){
    return new Date(value).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  }

  return (
    <div className="page-stack student-learning">
      {section==="Início" ? (
        <>
          <section className="dashboard-overview dashboard-overview--welcome student-dashboard-overview" aria-label="Resumo do aluno">
            <div className="dashboard-welcome">
              <div className="dashboard-welcome__copy">
                <span className="dashboard-welcome__eyebrow">BUDDY CLASS · SUA JORNADA</span>
                <h1>Olá, {firstName}!</h1>
                <p>Acompanhe suas atividades e as devolutivas do professor.</p>
              </div>
            </div>
            <div className="dashboard-metrics" aria-label="Resumo das atividades" aria-busy={isLoading||undefined}>
              <article className="metric-card">
                <span className="metric-card__top">
                  <span className="metric-card__icon metric-card__icon--blue" aria-hidden="true"><i className="fa-solid fa-list-check"/></span>
                  <strong>{isLoading?"—":visibleActivities.length}</strong>
                </span>
                <span>Disponíveis</span>
              </article>
              <article className="metric-card">
                <span className="metric-card__top">
                  <span className="metric-card__icon metric-card__icon--violet" aria-hidden="true"><i className="fa-solid fa-clock"/></span>
                  <strong>{isLoading?"—":pendingCorrections}</strong>
                </span>
                <span>Aguardando correção</span>
              </article>
              <article className="metric-card">
                <span className="metric-card__top">
                  <span className="metric-card__icon metric-card__icon--green" aria-hidden="true"><i className="fa-solid fa-circle-check"/></span>
                  <strong>{isLoading?"—":publishedFeedback}</strong>
                </span>
                <span>Devolutivas</span>
              </article>
            </div>
          </section>

          {!isLoading&&!error&&!data?.enrollments.length ? (
            <div className="dashboard-card student-class-notice">
              <span className="student-class-notice__icon"><i className="fa-solid fa-user-clock" aria-hidden="true"/></span>
              <div>
                <strong>Sua conta ainda não está vinculada a uma turma</strong>
                <p>Quando o professor vincular sua conta, os encontros e as atividades liberadas aparecerão aqui.</p>
              </div>
            </div>
          ) : null}

          <section className="dashboard-section" id="student-calendar">
            <div className="section-heading">
              <div>
                <span className="section-heading__eyebrow">ACOMPANHAMENTO</span>
                <h2>Calendário de aulas</h2>
              </div>
            </div>
            <div className="dashboard-card dashboard-card--calendar student-calendar-card">
              <MonthCalendar
                compact
                month={calendarMonth}
                sessions={calendarSessions}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onMonthChange={changeCalendarMonth}
                loading={calendarLoading}
              />
              <div className="home-calendar__day">
                <div className="home-calendar__day-heading">
                  <strong>{selectedDateLabel.charAt(0).toLocaleUpperCase("pt-BR")+selectedDateLabel.slice(1)}</strong>
                  <span>{selectedSessions.length} aula(s)</span>
                </div>
                {calendarLoadError ? <p className="inline-error" role="alert">{calendarLoadError}</p>:
                  calendarLoading ? <p className="home-calendar__empty">Carregando aulas...</p>:
                  selectedSessions.length ? (
                    <div className="home-calendar__events">
                      {selectedSessions.map(session=>(
                        <article className="home-calendar__event-card" key={session.id}>
                          <div className="home-calendar__event">
                            <span className="home-calendar__event-time">{formatTime(session.starts_at)}</span>
                            <span className="home-calendar__event-title">
                              <span className="home-calendar__event-name">{session.class_name}</span>
                              <span className="home-calendar__event-duration">{session.duration_minutes} min</span>
                            </span>
                            {session.meet_url&&session.status==="scheduled" ? (
                              <a href={session.meet_url} target="_blank" rel="noreferrer" aria-label={"Entrar na aula de "+session.class_name}>
                                <i className="fa-solid fa-video" aria-hidden="true"/>
                              </a>
                            ) : <span aria-hidden="true"/>}
                          </div>
                          {session.status==="completed" ? <small className="home-calendar__completed">Aula concluída</small>:null}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="home-calendar__empty">Nenhuma aula programada para este dia.</p>
                  )
                }
              </div>
            </div>
          </section>
        </>
      ) : section==="Atividades" ? (
        <section className="student-activity-list">
          <header className="page-heading student-activities-heading">
            <div>
              <span className="section-heading__eyebrow">SEU APRENDIZADO</span>
              <h1>Atividades</h1>
              <p>Acompanhe seu progresso e continue de onde parou.</p>
            </div>
          </header>
          {isLoading?<ListSkeleton rows={3}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Atividades",error)}</p>:
            !data?.enrollments.length ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-user-clock" title="Sua conta ainda não está vinculada a uma turma" description="O professor precisa vincular sua conta a uma turma. Depois disso, os módulos e as atividades liberadas aparecerão aqui."/>
              </div>
            ) : moduleCards.length===0 ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-layer-group" title="Nenhum módulo disponível" description="Quando um módulo for vinculado à sua turma, ele aparecerá aqui."/>
              </div>
            ) : (
              moduleCards.map(({module,entries,progress,availableCount},index)=>{
                const topic=/^m[oó]dulo\s+\d+$/i.test(module.title.trim())?"":module.title.trim();
                return <details className="student-module-card" key={module.id} open={index===0}>
                  <summary className="student-module-card__summary">
                    <span className="student-module-card__icon" aria-hidden="true"><i className="fa-solid fa-layer-group"/></span>
                    <span className="student-module-card__title">
                      <small>MÓDULO {module.position}</small>
                      <strong>Módulo {module.position}</strong>
                      {topic?<span>{topic}</span>:null}
                    </span>
                    <span className="student-module-card__count">
                      <strong>{progress.completed} de {progress.total}</strong>
                      <small>concluídas</small>
                    </span>
                    <i className="fa-solid fa-chevron-down student-module-card__chevron" aria-hidden="true"/>
                  </summary>
                  <div className="student-module-card__progress" role="progressbar"
                    aria-label={"Progresso do Módulo "+module.position}
                    aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percentage}>
                    <span style={{width:progress.percentage+"%"}}/>
                  </div>
                  <div className="student-module-card__content">
                    <div className="student-module-card__available">
                      <span>{availableCount} de {progress.total} atividade(s) disponíveis</span>
                    </div>
                    {entries.length ? entries.map(({activity,enrollmentId})=>(
                      <StudentActivity key={activity.id+enrollmentId} activity={activity} enrollmentId={enrollmentId}
                        items={data.items.filter(item=>item.activity_id===activity.id)}
                        responses={data.responses} evaluations={data.evaluations}
                        onSubmitted={()=>void refetch()}/>
                    )) : (
                      <p className="student-module-card__empty">O professor ainda não liberou atividades deste módulo. Quando o conteúdo for disponibilizado, ele aparecerá aqui.</p>
                    )}
                  </div>
                </details>;
              })
            )
          }
        </section>
      ) : (
        <StudentFinancePage userId={userId}/>
      )}
    </div>
  );
}
