import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { getStudentLearningData, submitStudentActivityResponse } from "../../../../features/students/learning";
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
import { formatAnswerValue, parseAnswerMap, relationOne } from "../../../../features/shared/domain";

type StudentHomePageProps={fullName:string;userId:string;section:StudentPage;focusEvaluationId:string|null};

function resultLabel(result:string){return result==="correct"?"Correto":result==="almost"?"Quase lá":"Precisa revisar"}

function StudentActivity({activity,enrollmentId,items,responses,evaluations,onSubmitted}:{
  activity:Activity;enrollmentId:string;items:Item[];responses:Response[];evaluations:Evaluation[];onSubmitted:()=>void;
}){
  const attempts=responses.filter(r=>r.activity_id===activity.id&&r.enrollment_id===enrollmentId).sort((a,b)=>a.attempt_number-b.attempt_number);
  const last=attempts[attempts.length-1];
  const lastEvaluation=last?evaluations.find(e=>e.response_id===last.id):undefined;
  const currentAttempt=last?last.attempt_number+1:1;
  const canSubmit=!last||Boolean(lastEvaluation);
  const [answers,setAnswers]=useState<Record<string,string|Record<string,string>>>({});
  const [sending,setSending]=useState(false);
  const [error,setError]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!items.length)return;
    const unanswered=items.some(item=>{
      const value=answers[item.id];
      if(item.answer_type==="matching"){
        const mapping:Record<string,string>=value&&typeof value==="object"?value:{};
        return !(item.answer_options.left_items??[]).length
          || (item.answer_options.left_items??[]).some(left=>!mapping[left]?.trim());
      }
      return typeof value!=="string"||!value.trim();
    });
    if(unanswered){setError("Responda todos os itens antes de enviar.");return}
    const responseText=JSON.stringify(answers);
    if(responseText.length>12000){setError("As respostas ultrapassaram o limite permitido.");return}
    setSending(true);setError("");
    try{
      await submitStudentActivityResponse(enrollmentId,activity.id,responseText);
      setAnswers({});invalidateCachedQueries("home:dashboard:");onSubmitted();
    }catch(cause){setError(describeSupabaseError("Envio da atividade",cause))}finally{setSending(false)}
  }
  return <article id={`student-activity-${activity.id}-${enrollmentId}`} className="student-activity-card" tabIndex={-1}>
    <div className="student-activity-card__heading">
      <div><span className="section-heading__eyebrow">ATIVIDADE</span><h3>{activity.title}</h3></div>
      {lastEvaluation?<span className="status-pill status-pill--active">{resultLabel(lastEvaluation.result)}</span>:last?<span className="status-pill">Aguardando correção</span>:<span className="status-pill">Nova</span>}
    </div>
    <p>{activity.instructions}</p>
    {activity.due_at?<small className="activity-deadline">Prazo: {new Date(activity.due_at).toLocaleString("pt-BR")}</small>:null}
    {lastEvaluation?<div className="student-feedback"><strong>Feedback do professor</strong><p>{lastEvaluation.feedback}</p><small>Enviado em {new Date(lastEvaluation.published_at).toLocaleString("pt-BR")}</small></div>:last?<div className="student-waiting">Sua resposta foi enviada. O professor ainda está corrigindo.</div>:null}
    {last&& !lastEvaluation?<div className="student-last-answer"><strong>Resposta enviada</strong><p>{Object.values(parseAnswerMap(last.response_text)).map(formatAnswerValue).join(" · ")||last.response_text}</p></div>:null}
    {attempts.length>=3&&lastEvaluation?<p className="student-waiting">Você já utilizou as três tentativas desta atividade.</p>:null}
    {canSubmit&&attempts.length<3?<form className="student-activity-form" onSubmit={submit}>
      <div className="student-attempt-label">Tentativa {currentAttempt} de 3</div>
      {items.map((item,index)=>{
        const answer=answers[item.id];
        const matchingAnswer:Record<string,string>=answer&&typeof answer==="object"?answer:{};
        const answerId=`answer-${activity.id}-${item.id}`;
        return <div className="student-question" key={item.id}>
          <label className="student-question__prompt" htmlFor={item.answer_type==="matching"||item.answer_type==="multiple_choice"?undefined:answerId}>
            <span>{index+1}. </span>{item.prompt}
          </label>
          {item.context?<small className="student-question__hint">{item.context}</small>:null}
          {item.answer_type==="multiple_choice"?(
            <div className="student-question__choices" role="radiogroup" aria-label={"Alternativas da questão "+(index+1)}>
              {(item.answer_options.choices??[]).map(choice=><label className="student-question__choice" key={choice}>
                <input type="radio" name={answerId} value={choice} checked={answer===choice} onChange={()=>setAnswers(old=>({...old,[item.id]:choice}))} required/>
                <span>{choice}</span>
              </label>)}
            </div>
          ):item.answer_type==="matching"?(
            <div className="student-question__matching">
              {(item.answer_options.left_items??[]).map(left=><label className="student-question__match-row" key={left}>
                <span>{left}</span>
                <select aria-label={"Correspondência para "+left} value={matchingAnswer[left]??""} onChange={event=>setAnswers(old=>({...old,[item.id]:{...(typeof old[item.id]==="object"?old[item.id] as Record<string,string>:{}),[left]:event.target.value}}))} required>
                  <option value="">Selecione</option>
                  {(item.answer_options.right_items??[]).map(option=><option key={option} value={option}>{option}</option>)}
                </select>
              </label>)}
            </div>
          ):item.answer_type==="fill_blank"?(
            <input id={answerId} className="student-question__short-answer" value={typeof answer==="string"?answer:""} onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))} maxLength={4000} required spellCheck placeholder="Complete the sentence..."/>
          ):(
            <textarea id={answerId} value={typeof answer==="string"?answer:""} onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))} maxLength={4000} required rows={3} spellCheck placeholder="Write your answer here..."/>
          )}
        </div>;
      })}
      {error?<p className="inline-error" role="alert">{error}</p>:null}
      <Button type="submit" isLoading={sending} loadingLabel="Enviando..." disabled={!items.length}>Enviar atividade</Button>
    </form>:null}
    {attempts.length>0?<details className="student-attempt-history"><summary>Histórico de tentativas ({attempts.length})</summary>{attempts.map(attempt=><div key={attempt.id}><strong>Tentativa {attempt.attempt_number}</strong><small>{new Date(attempt.submitted_at).toLocaleString("pt-BR")}</small></div>)}</details>:null}
  </article>;
}

export function StudentAreaPage({fullName,userId,section,focusEvaluationId}:StudentHomePageProps){
  const {data,isLoading,error,refetch}=useCachedQuery<LearningData>(
    "student:learning:"+userId,
    ()=>getStudentLearningData(userId),
    30000,
  );
    const visibleActivities=useMemo(()=>data?.activities??[],[data?.activities]);
  const publishedResponseIds=useMemo(
    ()=>new Set((data?.evaluations??[]).map(evaluation=>evaluation.response_id)),
    [data?.evaluations],
  );
  const pendingCorrections=(data?.responses??[]).filter(response=>!publishedResponseIds.has(response.id)).length;
  const publishedFeedback=(data?.evaluations??[]).length;
  const firstName=fullName.trim().split(/\s+/)[0]||"Aluno";
  const handledFocusId=useRef<string|null>(null);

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
    async()=>{
      if(!supabase)throw new Error("Supabase não configurado.");
      if(!enrolledClassIds.length)return [];
      const start=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1);
      const end=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,1);
      const {data:rows,error:calendarQueryError}=await supabase.from("class_sessions")
        .select("id,class_id,starts_at,duration_minutes,meet_url,status,class:classes(name)")
        .in("class_id",enrolledClassIds)
        .gte("starts_at",start.toISOString())
        .lt("starts_at",end.toISOString())
        .neq("status","canceled")
        .order("starts_at")
        .limit(300);
      if(calendarQueryError)throw calendarQueryError;
      return (rows??[]).map(row=>{
        const relatedClass=relationOne(row.class as {name:string}|Array<{name:string}>|null);
        return {
          id:row.id,
          class_id:row.class_id,
          starts_at:row.starts_at,
          duration_minutes:row.duration_minutes,
          meet_url:row.meet_url,
          status:row.status,
          class_name:relatedClass?.name??"Sua turma",
        } satisfies CalendarSession;
      });
    },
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
          {isLoading?<ListSkeleton rows={3}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Atividades",error)}</p>:
            !data?.enrollments.length ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-user-clock" title="Sua conta ainda não está vinculada a uma turma" description="O professor precisa vincular sua conta a uma turma. Depois disso, as atividades liberadas aparecerão aqui."/>
              </div>
            ) : visibleActivities.length===0 ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-list-check" title="Nenhuma atividade liberada" description="Não há atividades disponibilizadas para suas turmas no momento. Quando o professor liberar uma atividade, ela aparecerá aqui."/>
              </div>
            ) : (
              visibleActivities.flatMap(activity=>
                data.enrollments
                  .filter(enrollment=>data.moduleReleases.some(release=>release.activity_id===activity.id&&release.class_id===enrollment.class_id))
                  .map(enrollment=><StudentActivity key={activity.id+enrollment.id} activity={activity} enrollmentId={enrollment.id} items={data.items.filter(i=>i.activity_id===activity.id)} responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}/>)
              )
            )
          }
        </section>
      ) : (
        <StudentFinancePage userId={userId}/>
      )}
    </div>
  );
}
