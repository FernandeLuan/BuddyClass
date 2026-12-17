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
import { CalendarEventExport } from "../../../../components/calendar/CalendarEventExport";
import { Modal } from "../../../../components/ui/Modal";
import type { StudentPage } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery, invalidateCachedQueries } from "../../../../lib/queryCache";
import { formatAnswerValue, getLatestActivitySubmissions, parseAnswerMap } from "../../../../features/shared/domain";

type StudentHomePageProps={fullName:string;userId:string;section:StudentPage;focusEvaluationId:string|null;focusActivityId:string|null;onNavigate:(page:StudentPage)=>void};

function resultLabel(result:string){return result==="correct"?"Correto":"Precisa revisar"}

function StudentActivity({activity,unitNumber,enrollmentId,items,responses,evaluations,onSubmitted,onOpen,detailOnly=false}:{ 
  activity:Activity;unitNumber:number;enrollmentId:string;items:Item[];responses:Response[];evaluations:Evaluation[];onSubmitted:()=>void;onOpen:()=>void;detailOnly?:boolean;
}){
  const attempts=responses
    .filter(response=>response.activity_id===activity.id&&response.enrollment_id===enrollmentId)
    .sort((a,b)=>a.attempt_number-b.attempt_number);
  const last=attempts[attempts.length-1];
  const lastEvaluation=last?evaluations.find(evaluation=>evaluation.response_id===last.id):undefined;
  const unitMatch=activity.title.match(/^(Unit\s+\d+)\b/i);
  const unitLabel=unitMatch?.[1]??("Unit "+unitNumber);
  const activityDescriptor=activity.title.replace(/^Unit\s+\d+\s*[—–-]\s*/i,"").trim();
  const activityStatus=lastEvaluation
    ? resultLabel(lastEvaluation.result)
    : last?"Aguardando correção":"Nova";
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

  const activityContent = (
<article id={`student-activity-${activity.id}-${enrollmentId}`} className="student-activity-card" tabIndex={-1}>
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
</article>
  );

  if(detailOnly) return activityContent;

  return (
    <button type="button" className="student-activity-item__summary" onClick={onOpen}
      aria-label={unitLabel+" — "+activityDescriptor+" — "+activityStatus}>
      <span className="student-activity-item__copy">
        <strong>{unitLabel}</strong>
        <small>{activityDescriptor}</small>
      </span>
      <span className={activityStatusClass}>{activityStatus}</span>
      <i className="fa-solid fa-chevron-right student-activity-item__chevron" aria-hidden="true"/>
    </button>
  );
}

export function StudentAreaPage({fullName,userId,section,focusEvaluationId,focusActivityId,onNavigate}:StudentHomePageProps){
  const {data,isLoading,error,refetch}=useCachedQuery<LearningData>(
    "student:learning:"+userId,
    ()=>getStudentLearningData(userId),
    30000,
  );
    const visibleActivities=useMemo(()=>data?.activities??[],[data?.activities]);
  const moduleGroups=useMemo(()=>{
    if(!data)return [];
    const groups=new Map<string,{
      key:string;moduleId:string;moduleTitle:string;modulePosition:number;enrollmentId:string;
      previewItems:LearningData["modulePreviews"];activities:Activity[];
    }>();
    for(const assignment of data.moduleAssignments){
      const enrollment=data.enrollments.find(item=>item.class_id===assignment.class_id);
      if(!enrollment)continue;
      const module=data.modules.find(item=>item.id===assignment.module_id);
      const key=enrollment.id+":"+assignment.module_id;
      if(groups.has(key))continue;
      const previewItems=data.modulePreviews
        .filter(item=>item.class_id===assignment.class_id&&item.module_id===assignment.module_id)
        .sort((a,b)=>a.activity_position-b.activity_position);
      const releasedIds=new Set(previewItems
        .filter(item=>item.is_released&&item.activity_id)
        .map(item=>item.activity_id as string));
      groups.set(key,{
        key,
        moduleId:assignment.module_id,
        moduleTitle:module?.title??"Módulo",
        modulePosition:module?.position??0,
        enrollmentId:enrollment.id,
        previewItems,
        activities:data.activities.filter(activity=>releasedIds.has(activity.id)),
      });
    }
    return [...groups.values()]
      .sort((a,b)=>a.modulePosition-b.modulePosition)
      .map(group=>{
        const submittedIds=new Set(data.responses
          .filter(response=>response.enrollment_id===group.enrollmentId)
          .map(response=>response.activity_id));
        const completedCount=group.activities.filter(activity=>submittedIds.has(activity.id)).length;
        return {
          ...group,
          completedCount,
          totalCount:group.previewItems.length,
        };
      });
  },[data]);
  const [selectedModuleKey, setSelectedModuleKey] = useState<string | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<{ moduleKey: string; activityId: string; enrollmentId: string; unitNumber: number } | null>(null);
  const selectedModuleGroup = moduleGroups.find(group => group.key === selectedModuleKey);
  const selectedUnitGroup = selectedUnit ? moduleGroups.find(group => group.key === selectedUnit.moduleKey) : undefined;
  const selectedUnitActivity = selectedUnitGroup?.activities.find(activity => activity.id === selectedUnit?.activityId);
  function returnToModule() {
    if (!selectedUnit) return;
    setSelectedModuleKey(selectedUnit.moduleKey);
    setSelectedUnit(null);
  }

  const latestResponses=useMemo(
    ()=>getLatestActivitySubmissions(data?.responses??[]),
    [data?.responses],
  );
  const latestResponseIds=useMemo(()=>new Set(latestResponses.map(response=>response.id)),[latestResponses]);
  const publishedResponseIds=useMemo(
    ()=>new Set((data?.evaluations??[]).filter(evaluation=>latestResponseIds.has(evaluation.response_id)).map(evaluation=>evaluation.response_id)),
    [data?.evaluations,latestResponseIds],
  );
  const pendingCorrections=latestResponses.filter(response=>!publishedResponseIds.has(response.id)).length;
  const publishedFeedback=publishedResponseIds.size;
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
  const [expandedUpcomingClassIds,setExpandedUpcomingClassIds]=useState<string[]>([]);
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
  const [showAllSessions,setShowAllSessions]=useState(false);
  const visibleSessions=showAllSessions?selectedSessions:selectedSessions.slice(0,1);

  useEffect(()=>{
    setShowAllSessions(false);
    if(section!=="Turma")setExpandedUpcomingClassIds([]);
  },[selectedDate,section]);
  const selectedDateLabel=new Date(selectedDate+"T12:00:00").toLocaleDateString("pt-BR",{
    weekday:"long",day:"numeric",month:"long",
  });
  const calendarLoadError=calendarError?describeSupabaseError("Calendário de aulas",calendarError):"";

  useEffect(()=>{
    if(section!=="Atividades"||!focusEvaluationId||!data||handledFocusId.current===focusEvaluationId)return;
    const evaluation=data.evaluations.find(item=>item.id===focusEvaluationId);
    const response=evaluation?data.responses.find(item=>item.id===evaluation.response_id):undefined;
    if(!response)return;
    const focusGroup=moduleGroups.find(group=>group.enrollmentId===response.enrollment_id&&group.activities.some(activity=>activity.id===response.activity_id));
    const preview=focusGroup?.previewItems.find(item=>item.activity_id===response.activity_id&&item.is_released);
    if(!focusGroup||!preview)return;
    handledFocusId.current=focusEvaluationId;
    setSelectedModuleKey(null);
    setSelectedUnit({
      moduleKey:focusGroup.key,
      activityId:response.activity_id,
      enrollmentId:response.enrollment_id,
      unitNumber:preview.activity_position+((focusGroup.modulePosition-1)*15),
    });
  },[section,focusEvaluationId,data,moduleGroups]);

  useEffect(()=>{
    if(section!=="Atividades"||!focusActivityId||!data||handledActivityFocusId.current===focusActivityId)return;
    if(!visibleActivities.some(activity=>activity.id===focusActivityId))return;
    const focusGroup=moduleGroups.find(group=>group.activities.some(activity=>activity.id===focusActivityId));
    const preview=focusGroup?.previewItems.find(item=>item.activity_id===focusActivityId&&item.is_released);
    if(!focusGroup||!preview)return;
    handledActivityFocusId.current=focusActivityId;
    setSelectedModuleKey(null);
    setSelectedUnit({
      moduleKey:focusGroup.key,
      activityId:focusActivityId,
      enrollmentId:focusGroup.enrollmentId,
      unitNumber:preview.activity_position+((focusGroup.modulePosition-1)*15),
    });
  },[section,focusActivityId,data,visibleActivities,moduleGroups]);

  useEffect(()=>{
    if(section!=="Atividades"){
      setSelectedModuleKey(null);
      setSelectedUnit(null);
    }
  },[section]);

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
              <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir atividades disponíveis" onClick={()=>onNavigate("Atividades")}>
                <span className="metric-card__top">
                  <span className="metric-card__icon metric-card__icon--blue" aria-hidden="true"><i className="fa-solid fa-list-check"/></span>
                  <strong>{isLoading?"—":visibleActivities.length}</strong>
                </span>
                <span>Disponíveis</span>
              </button>
              <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir atividades aguardando correção" onClick={()=>onNavigate("Atividades")}>
                <span className="metric-card__top">
                  <span className="metric-card__icon metric-card__icon--violet" aria-hidden="true"><i className="fa-solid fa-clock"/></span>
                  <strong>{isLoading?"—":pendingCorrections}</strong>
                </span>
                <span>Aguardando correção</span>
              </button>
              <button type="button" className="metric-card metric-card--interactive" aria-label="Abrir devolutivas do professor" onClick={()=>onNavigate("Atividades")}>
                <span className="metric-card__top">
                  <span className="metric-card__icon metric-card__icon--green" aria-hidden="true"><i className="fa-solid fa-circle-check"/></span>
                  <strong>{isLoading?"—":publishedFeedback}</strong>
                </span>
                <span>Devolutivas</span>
              </button>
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
              {calendarLoadError ? <p className="inline-error" role="alert">{calendarLoadError}</p> : selectedSessions.length > 0 && !calendarLoading ? (
              <div className="home-calendar__day">
                <div className="home-calendar__day-heading">
                  <strong>{selectedDateLabel.charAt(0).toLocaleUpperCase("pt-BR")+selectedDateLabel.slice(1)}</strong>
                  <span>{selectedSessions.length} aula(s)</span>
                </div>
                {calendarLoadError ? <p className="inline-error" role="alert">{calendarLoadError}</p>:
                  calendarLoading ? <p className="home-calendar__empty">Carregando aulas...</p>:
                  selectedSessions.length ? (
                    <div className="home-calendar__events-wrap">
                    <div className="home-calendar__events">
                      {visibleSessions.map(session=>(
                        <article className="home-calendar__event-card" key={session.id}>
                          <div className="home-calendar__event">
                            <span className="home-calendar__event-time">{formatTime(session.starts_at)}</span>
                            <span className="home-calendar__event-title">
                              <span className="home-calendar__event-name">{session.class_name}</span>
                              <span className="home-calendar__event-duration">{session.duration_minutes} min</span>
                            </span>
                            {session.meet_url&&session.status==="scheduled" ? (
                              <a className="home-calendar__event-join" href={session.meet_url} target="_blank" rel="noreferrer" aria-label={"Entrar na aula de "+session.class_name}>
                                <i className="fa-solid fa-video" aria-hidden="true"/>
                                <span>Entrar</span>
                              </a>
                            ) : <span aria-hidden="true"/>}
                          </div>
                          <CalendarEventExport title={"Aula: " + session.class_name} startsAt={session.starts_at} durationMinutes={session.duration_minutes} description={session.meet_url ? "Link da aula: " + session.meet_url : "Aula agendada no Buddy Class."} />
                          {session.status==="completed" ? <small className="home-calendar__completed">Aula concluída</small>:null}
                        </article>
                      ))}
                    </div>
                    {selectedSessions.length>1?(
                      <button type="button" className="home-calendar__show-more"
                        aria-expanded={showAllSessions}
                        onClick={()=>setShowAllSessions(current=>!current)}>
                        {showAllSessions?"Ver menos":"Ver mais ("+(selectedSessions.length-1)+")"}
                        <i className={"fa-solid "+(showAllSessions?"fa-chevron-up":"fa-chevron-down")} aria-hidden="true"/>
                      </button>
                    ):null}
                    </div>
                  ) : null}
              </div>
              ) : null}
            </div>
          </section>
        </>
      ) : section==="Turma" ? (
        <section className="student-class-area">
          {isLoading ? <ListSkeleton rows={3}/> : error ? (
            <p className="inline-error" role="alert">{describeSupabaseError("Turmas",error)}</p>
          ) : !data?.classes.length ? (
            <div className="student-empty-panel">
              <EmptyState icon="fa-chalkboard-user" title="Você ainda não está vinculado a uma turma" description="Assim que o professor vincular sua conta, os alunos, horários e materiais aparecerão aqui."/>
            </div>
          ) : (
            <div className="student-class-area__list">
              {data.classes.map(classRow=>{
                const showAllUpcoming=expandedUpcomingClassIds.includes(classRow.class_id);
                const visibleUpcomingSessions=showAllUpcoming
                  ? classRow.upcoming_sessions
                  : classRow.upcoming_sessions.slice(0,1);
                return (
                <article className="student-class-card" key={classRow.class_id}>
                  <header className="student-class-card__header">
                    <span className="student-class-card__icon" aria-hidden="true"><i className="fa-solid fa-chalkboard-user"/></span>
                    <div>
                      <h2>{classRow.class_name}</h2>
                      <p>{classRow.class_description||"Sua turma de inglês no Buddy Class."}</p>
                    </div>
                    <span className="status-pill status-pill--active">Ativa</span>
                  </header>
                  <section className="student-class-card__section">
                    <div className="student-class-card__section-title">
                      <strong>Alunos da turma</strong>
                      <span>{classRow.classmates.length} participante(s)</span>
                    </div>
                    {classRow.classmates.length ? (
                      <div className="student-classmates">
                        {classRow.classmates.map((student,index)=>(
                          <div className="student-classmate" key={student.full_name+"-"+index}>
                            <span className="student-classmate__avatar" aria-hidden="true">{student.full_name.trim().charAt(0).toLocaleUpperCase("pt-BR")||"A"}</span>
                            <strong>{student.full_name}</strong>
                            {student.is_self?<small>Você</small>:null}
                          </div>
                        ))}
                      </div>
                    ) : <p className="student-class-card__empty">Nenhum aluno listado.</p>}
                  </section>
                  <section className="student-class-card__section">
                    <div className="student-class-card__section-title">
                      <strong>Próximos encontros</strong>
                      <span>{classRow.upcoming_sessions.length}</span>
                    </div>
                    {classRow.upcoming_sessions.length ? (
                      <div className="student-class-sessions">
                        {visibleUpcomingSessions.map(session=>(
                          <article className="student-class-session" key={session.id}>
                            <span className="student-class-session__date">
                              <strong>{new Date(session.starts_at).toLocaleDateString("pt-BR",{day:"2-digit"})}</strong>
                              <small>{new Date(session.starts_at).toLocaleDateString("pt-BR",{month:"short"})}</small>
                            </span>
                            <div className="student-class-session__copy">
                              <strong>{new Date(session.starts_at).toLocaleDateString("pt-BR",{weekday:"long"})}</strong>
                              <small>{new Date(session.starts_at).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} · {session.duration_minutes} min</small>
                            </div>
                            {session.meet_url ? (
                              <a className="student-class-session__join" href={session.meet_url} target="_blank" rel="noopener noreferrer" aria-label={"Entrar no encontro de "+classRow.class_name}>
                                <i className="fa-solid fa-video" aria-hidden="true"/> Entrar
                              </a>
                            ) : <span className="student-class-session__no-link">Sem link</span>}
                          </article>
                        ))}
                      </div>
                    ) : <p className="student-class-card__empty">Ainda não há encontros futuros agendados.</p>}
                    {classRow.upcoming_sessions.length>1 ? (
                      <button type="button" className="home-calendar__show-more"
                        aria-expanded={showAllUpcoming}
                        onClick={()=>setExpandedUpcomingClassIds(current=>
                          showAllUpcoming
                            ? current.filter(id=>id!==classRow.class_id)
                            : [...current,classRow.class_id]
                        )}>
                        {showAllUpcoming
                          ? "Ver menos"
                          : "Ver mais ("+(classRow.upcoming_sessions.length-1)+")"}
                        <i className={"fa-solid "+(showAllUpcoming?"fa-chevron-up":"fa-chevron-down")} aria-hidden="true"/>
                      </button>
                    ) : null}
                  </section>
                  <section className="student-class-card__section student-class-material">
                    <div className="student-class-card__section-title">
                      <strong>Conteúdo auxiliar da aula</strong>
                      <i className="fa-solid fa-book-open" aria-hidden="true"/>
                    </div>
                    {classRow.auxiliary_content_url ? (
                      <a className="student-class-material__link" href={classRow.auxiliary_content_url} target="_blank" rel="noopener noreferrer">
                        <span className="student-class-material__icon" aria-hidden="true"><i className="fa-solid fa-file-arrow-up"/></span>
                        <span className="student-class-material__copy">
                          <strong>{classRow.auxiliary_content_title||"Material de apoio"}</strong>
                          <small>Conteúdo disponibilizado pelo professor</small>
                        </span>
                        <span className="student-class-material__action" aria-label="Abrir material"><i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"/></span>
                      </a>
                    ) : <p className="student-class-card__empty">O professor ainda não disponibilizou um link de apoio para esta turma.</p>}
                  </section>
                  <footer className="student-class-card__footer">
                    <Button type="button" onClick={()=>onNavigate("Atividades")}>
                      <i className="fa-solid fa-list-check" aria-hidden="true"/> Ver atividades da turma
                    </Button>
                  </footer>
                </article>
                );
              })}
            </div>
          )}
        </section>
      ) : section==="Atividades" ? (
        <section className="student-activity-list">
          {isLoading?<ListSkeleton rows={3}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Atividades",error)}</p>:
            !data?.enrollments.length ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-user-clock" title="Sua conta ainda não está vinculada a uma turma" description="O professor precisa vincular sua conta a uma turma. Depois disso, as atividades liberadas aparecerão aqui."/>
              </div>
            ) : moduleGroups.length===0 ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-layer-group" title="Nenhum módulo vinculado" description="O professor ainda não vinculou módulos às suas turmas. Quando isso acontecer, o conteúdo e as prévias das atividades aparecerão aqui."/>
              </div>
            ) : (
              moduleGroups.map(group=>{
                const progress=group.totalCount?Math.round(group.completedCount/group.totalCount*100):0;
                const releasedCount=group.previewItems.filter(item=>item.is_released).length;
                return <button type="button" className="student-module-card student-module-card__summary"
                  key={group.key} onClick={()=>setSelectedModuleKey(group.key)} aria-haspopup="dialog">
                  <span className="student-module-card__icon" aria-hidden="true"><i className="fa-solid fa-book-open"/></span>
                  <span className="student-module-card__identity">
                    <strong>{group.moduleTitle}</strong>
                    <small>{releasedCount} de {group.totalCount} atividades liberadas</small>
                  </span>
                  <span className="student-module-card__progress-copy">
                    <strong>{group.completedCount} de {group.totalCount}</strong>
                    <small>concluídas</small>
                  </span>
                  <span className="student-module-card__progress" role="progressbar" aria-label={"Progresso de "+group.moduleTitle}
                    aria-valuemin={0} aria-valuemax={group.totalCount} aria-valuenow={group.completedCount}>
                    <span style={{width:progress+"%"}}/>
                  </span>
                  <i className="fa-solid fa-chevron-right student-module-card__chevron" aria-hidden="true"/>
                </button>;
              })
            )
          }
          {selectedModuleGroup && data ? (
            <Modal
              title={selectedModuleGroup.moduleTitle}
              description={selectedModuleGroup.previewItems.filter(item=>item.is_released).length + " de " + selectedModuleGroup.totalCount + " atividades liberadas · " + selectedModuleGroup.completedCount + " concluídas"}
              eyebrow="MÓDULO"
              icon="fa-book-open"
              className="student-module-modal"
              onClose={()=>setSelectedModuleKey(null)}
            >
              <div className="student-module-card__activities student-module-modal__activities">
                {selectedModuleGroup.previewItems.length===0?<div className="student-module-empty">Ainda não há atividades cadastradas neste módulo.</div>:null}
                {selectedModuleGroup.previewItems.map(preview=>{
                  const activity=preview.activity_id
                    ? selectedModuleGroup.activities.find(item=>item.id===preview.activity_id)
                    : undefined;
                  return activity&&preview.is_released
                    ? <StudentActivity key={activity.id+selectedModuleGroup.enrollmentId} activity={activity}
                        unitNumber={preview.activity_position+((selectedModuleGroup.modulePosition-1)*15)}
                        enrollmentId={selectedModuleGroup.enrollmentId} items={data.items.filter(item=>item.activity_id===activity.id)}
                        responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}
                        onOpen={()=>{setSelectedModuleKey(null);setSelectedUnit({
                          moduleKey:selectedModuleGroup.key,
                          activityId:activity.id,
                          enrollmentId:selectedModuleGroup.enrollmentId,
                          unitNumber:preview.activity_position+((selectedModuleGroup.modulePosition-1)*15),
                        });}}/>
                    : <article className="student-activity-preview student-activity-preview--locked" key={selectedModuleGroup.key+"-preview-"+preview.activity_position} aria-disabled="true">
                        <span className="student-activity-preview__icon" aria-hidden="true"><i className="fa-solid fa-lock"/></span>
                        <span className="student-activity-preview__copy">
                          <strong>Unit {preview.activity_position+((selectedModuleGroup.modulePosition-1)*15)}</strong>
                          <small>Ainda não liberada</small>
                        </span>
                      </article>;
                })}
              </div>
            </Modal>
          ) : null}
          {selectedUnit&&selectedUnitGroup&&selectedUnitActivity&&data ? (
            <Modal
              title={"Unit "+selectedUnit.unitNumber}
              description={selectedUnitActivity.title.replace(/^Unit\s+\d+\s*[—–-]\s*/i,"").trim()||"Atividade da unidade"}
              eyebrow="ATIVIDADE"
              icon="fa-book-open"
              className="student-unit-modal"
              onClose={returnToModule}
              footer={<Button type="button" variant="secondary" onClick={returnToModule}><i className="fa-solid fa-arrow-left" aria-hidden="true"/> Voltar ao módulo</Button>}
            >
              <StudentActivity
                activity={selectedUnitActivity}
                unitNumber={selectedUnit.unitNumber}
                enrollmentId={selectedUnit.enrollmentId}
                items={data.items.filter(item=>item.activity_id===selectedUnitActivity.id)}
                responses={data.responses}
                evaluations={data.evaluations}
                onSubmitted={()=>void refetch()}
                onOpen={()=>undefined}
                detailOnly
              />
            </Modal>
          ) : null}
        </section>
      ) : (
        <StudentFinancePage userId={userId}/>
      )}
    </div>
  );
}
