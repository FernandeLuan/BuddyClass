import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { BuddyMascot } from "../../../../components/mascot/BuddyMascot";
import { StudentFinancePage } from "./StudentFinancePage";
import { MonthCalendar, localDateKey, type CalendarSession } from "../../../../components/ui/MonthCalendar";
import type { StudentPage } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery, invalidateCachedQueries } from "../../../../lib/queryCache";

type Item={id:string;activity_id:string;prompt:string;context:string|null;position:number};
type Response={id:string;enrollment_id:string;activity_id:string;response_text:string;attempt_number:number;submitted_at:string};
type Evaluation={id:string;response_id:string;result:string;feedback:string;published_at:string;created_at:string};
type Activity={id:string;title:string;instructions:string;due_at:string|null;module_id:string};
type LearningData={
  enrollments:{id:string;class_id:string}[];
  activities:Activity[];
  items:Item[];
  responses:Response[];
  evaluations:Evaluation[];
  moduleReleases:{activity_id:string;class_id:string;module_id:string}[];
};
type StudentHomePageProps={fullName:string;userId:string;section:StudentPage;focusEvaluationId:string|null};

function parseAnswers(value:string):Record<string,string>{
  try{const parsed=JSON.parse(value) as unknown;if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed))return Object.fromEntries(Object.entries(parsed).map(([k,v])=>[k,String(v??"")]))}catch{/* legacy submission */}
  return {};
}
function resultLabel(result:string){return result==="correct"?"Correto":result==="almost"?"Quase lá":"Precisa revisar"}
function relationOne<T>(value:T|T[]|null|undefined):T|undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}

function StudentActivity({activity,enrollmentId,items,responses,evaluations,onSubmitted}:{
  activity:Activity;enrollmentId:string;items:Item[];responses:Response[];evaluations:Evaluation[];onSubmitted:()=>void;
}){
  const attempts=responses.filter(r=>r.activity_id===activity.id&&r.enrollment_id===enrollmentId).sort((a,b)=>a.attempt_number-b.attempt_number);
  const last=attempts[attempts.length-1];
  const lastEvaluation=last?evaluations.find(e=>e.response_id===last.id):undefined;
  const currentAttempt=last?last.attempt_number+1:1;
  const canSubmit=!last||Boolean(lastEvaluation);
  const [answers,setAnswers]=useState<Record<string,string>>({});
  const [sending,setSending]=useState(false);
  const [error,setError]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!items.length)return;
    if(items.some(item=>!answers[item.id]?.trim())){setError("Responda todos os itens antes de enviar.");return}
    const responseText=JSON.stringify(answers);
    if(responseText.length>12000){setError("As respostas ultrapassaram o limite permitido.");return}
    setSending(true);setError("");
    try{
      const {error:submitError}=await supabase.rpc("submit_student_response",{p_enrollment_id:enrollmentId,p_activity_id:activity.id,p_response_text:responseText});
      if(submitError)throw submitError;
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
    {last&& !lastEvaluation?<div className="student-last-answer"><strong>Resposta enviada</strong><p>{Object.entries(parseAnswers(last.response_text)).map(([,value])=>value).join(" · ")||last.response_text}</p></div>:null}
    {attempts.length>=3&&lastEvaluation?<p className="student-waiting">Você já utilizou as três tentativas desta atividade.</p>:null}
    {canSubmit&&attempts.length<3?<form className="student-activity-form" onSubmit={submit}>
      <div className="student-attempt-label">Tentativa {currentAttempt} de 3</div>
      {items.map((item,index)=><div className="student-question" key={item.id}>
        <label htmlFor={`answer-${activity.id}-${item.id}`}><span> {index+1}. </span>{item.prompt}</label>
        {item.context?<small>{item.context}</small>:null}
        <textarea id={`answer-${activity.id}-${item.id}`} value={answers[item.id]??""} onChange={e=>setAnswers(old=>({...old,[item.id]:e.target.value}))} maxLength={4000} required rows={3} spellCheck placeholder="Write your answer in English..."/>
      </div>)}
      {error?<p className="inline-error" role="alert">{error}</p>:null}
      <Button type="submit" isLoading={sending} loadingLabel="Enviando..." disabled={!items.length}>Enviar atividade</Button>
    </form>:null}
    {attempts.length>0?<details className="student-attempt-history"><summary>Histórico de tentativas ({attempts.length})</summary>{attempts.map(attempt=><div key={attempt.id}><strong>Tentativa {attempt.attempt_number}</strong><small>{new Date(attempt.submitted_at).toLocaleString("pt-BR")}</small></div>)}</details>:null}
  </article>;
}

export function StudentHomePage({fullName,userId,section,focusEvaluationId}:StudentHomePageProps){
  const {data,isLoading,error,refetch}=useCachedQuery<LearningData>("student:learning:"+userId,async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const {data:enrollments,error:enrollmentError}=await supabase.from("enrollments")
      .select("id,class_id").eq("student_id",userId).eq("status","active");
    if(enrollmentError)throw enrollmentError;
    const activeEnrollments=(enrollments??[]) as LearningData["enrollments"];
    if(!activeEnrollments.length)return {enrollments:[],activities:[],items:[],responses:[],evaluations:[],moduleReleases:[]};

    // Filter release batches in PostgREST before downloading rows. Previously the
    // student client fetched the entire activity and release-item catalogs.
    const enrolledClassIds=[...new Set(activeEnrollments.map(enrollment=>enrollment.class_id))];
    const batchItemsQuery=await supabase.from("activity_release_batch_items")
      .select("activity_id,batch:activity_release_batches!activity_release_batch_items_batch_id_fkey!inner(class_id,module_id,status)")
      .in("batch.class_id",enrolledClassIds)
      .eq("batch.status","released");
    if(batchItemsQuery.error)throw batchItemsQuery.error;

    const moduleReleases=(batchItemsQuery.data??[]).flatMap(row=>{
      const batch=relationOne(row.batch as {class_id:string;module_id:string;status:string}|Array<{class_id:string;module_id:string;status:string}>|null);
      return batch
        ? [{activity_id:row.activity_id,class_id:batch.class_id,module_id:batch.module_id}]
        : [];
    });
    const activityIds=[...new Set(moduleReleases.map(release=>release.activity_id))];
    if(!activityIds.length){
      return {enrollments:activeEnrollments,activities:[],items:[],responses:[],evaluations:[],moduleReleases};
    }

    const activitiesQuery=await supabase.from("activities")
      .select("id,title,instructions,due_at,module_id")
      .in("id",activityIds).eq("active",true).order("position");
    if(activitiesQuery.error)throw activitiesQuery.error;
    const eligibleActivities=(activitiesQuery.data??[]) as Activity[];
    const eligibleActivityIds=eligibleActivities.map(activity=>activity.id);
    if(!eligibleActivityIds.length){
      return {enrollments:activeEnrollments,activities:[],items:[],responses:[],evaluations:[],moduleReleases};
    }

    const releaseKeys=new Set(moduleReleases.map(release=>release.activity_id+":"+release.class_id));
    const eligibleEnrollments=activeEnrollments.filter(enrollment=>
      eligibleActivityIds.some(activityId=>releaseKeys.has(activityId+":"+enrollment.class_id)),
    );
    const enrollmentIds=eligibleEnrollments.map(enrollment=>enrollment.id);
    if(!enrollmentIds.length){
      return {enrollments:activeEnrollments,activities:[],items:[],responses:[],evaluations:[],moduleReleases};
    }

    const [items,responses]=await Promise.all([
      supabase.from("activity_items").select("id,activity_id,prompt,context,position").in("activity_id",eligibleActivityIds).order("position"),
      supabase.from("student_responses").select("id,enrollment_id,activity_id,response_text,attempt_number,submitted_at")
        .in("activity_id",eligibleActivityIds).in("enrollment_id",enrollmentIds).order("submitted_at"),
    ]);
    if(items.error)throw items.error;
    if(responses.error)throw responses.error;
    const responseRows=(responses.data??[]) as Response[];
    const responseIds=responseRows.map(response=>response.id);
    const evaluationsQuery=responseIds.length
      ? await supabase.from("evaluation_attempts").select("id,response_id,result,feedback,published_at,created_at")
          .in("response_id",responseIds).not("published_at","is",null).order("created_at",{ascending:false})
      : {data:[],error:null};
    if(evaluationsQuery.error)throw evaluationsQuery.error;
    return {
      enrollments:activeEnrollments,
      activities:eligibleActivities,
      items:(items.data??[]) as Item[],
      responses:responseRows,
      evaluations:(evaluationsQuery.data??[]) as Evaluation[],
      moduleReleases,
    };
  },30000);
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
          <section className="dashboard-overview student-dashboard-overview" aria-label="Resumo do aluno">
            <div className="dashboard-welcome">
              <div className="dashboard-welcome__copy">
                <h1>Olá, {firstName}!</h1>
                <p>Acompanhe suas atividades e as devolutivas do professor.</p>
              </div>
              <BuddyMascot size="small" decorative />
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
