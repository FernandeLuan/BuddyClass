import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { NotificationCenter, type NotificationRow } from "../../../../components/notifications/NotificationCenter";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery, invalidateCachedQueries } from "../../../../lib/queryCache";

type Item={id:string;activity_id:string;prompt:string;context:string|null;position:number};
type Response={id:string;enrollment_id:string;activity_id:string;response_text:string;attempt_number:number;submitted_at:string};
type Evaluation={id:string;response_id:string;result:string;feedback:string;published_at:string;created_at:string};
type Activity={id:string;title:string;instructions:string;due_at:string|null;class_id:string|null;module_id:string|null;unit_version:{unit_id:string}|Array<{unit_id:string}>|null};
type LearningData={
  enrollments:{id:string;class_id:string}[];
  activities:Activity[];
  items:Item[];
  responses:Response[];
  evaluations:Evaluation[];
  releases:{unit_id:string;class_id:string}[];
  moduleReleases:{activity_id:string;class_id:string;module_id:string}[];
};
type StudentHomePageProps={fullName:string;userId:string;onSignOut:()=>void};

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

export function StudentHomePage({fullName,userId,onSignOut}:StudentHomePageProps){
  const {data,isLoading,error,refetch}=useCachedQuery<LearningData>("student:learning:"+userId,async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const {data:enrollments,error:enrollmentError}=await supabase.from("enrollments").select("id,class_id").eq("student_id",userId).eq("status","active");
    if(enrollmentError)throw enrollmentError;
    const activeEnrollments=(enrollments??[]) as LearningData["enrollments"];
    if(!activeEnrollments.length)return {enrollments:[],activities:[],items:[],responses:[],evaluations:[],releases:[],moduleReleases:[]};
    const {data:activities,error:activityError}=await supabase.from("activities").select("id,title,instructions,due_at,class_id,module_id,unit_version:unit_versions(unit_id)").eq("active",true).order("position");
    if(activityError)throw activityError;
    const activityRows=(activities??[]) as unknown as Activity[];
    const enrolledClassIds=new Set(activeEnrollments.map(e=>e.class_id));
    const moduleBatchItemsQuery=await supabase.from("activity_release_batch_items")
      .select("activity_id,batch:activity_release_batches!activity_release_batch_items_batch_id_fkey!inner(class_id,module_id,status)");
    if(moduleBatchItemsQuery.error)throw moduleBatchItemsQuery.error;
    const moduleReleases=(moduleBatchItemsQuery.data??[]).flatMap(row=>{
      const batch=relationOne(row.batch as {class_id:string;module_id:string|null;status:string}|Array<{class_id:string;module_id:string|null;status:string}>|null);
      return batch&&batch.status==="released"&&batch.module_id&&enrolledClassIds.has(batch.class_id)
        ? [{activity_id:row.activity_id,class_id:batch.class_id,module_id:batch.module_id}]
        : [];
    });
    const legacyUnitIds=[...new Set(activityRows.filter(a=>!a.class_id&&!a.module_id).map(a=>relationOne(a.unit_version)?.unit_id).filter((v):v is string=>Boolean(v)))];
    const releasesQuery=legacyUnitIds.length
      ? await supabase.from("unit_releases").select("unit_id,class_id").in("unit_id",legacyUnitIds)
      : {data:[],error:null};
    if(releasesQuery.error)throw releasesQuery.error;
    const releases=(releasesQuery.data??[]).filter(r=>enrolledClassIds.has(r.class_id)) as LearningData["releases"];
    const eligibleUnitIds=new Set(releases.map(r=>r.unit_id));
    const eligibleActivities=activityRows.filter(activity =>
      activity.class_id
        ? enrolledClassIds.has(activity.class_id)
        : activity.module_id
          ? moduleReleases.some(release=>release.activity_id===activity.id)
          : eligibleUnitIds.has(relationOne(activity.unit_version)?.unit_id??""),
    );
    const activityIds=eligibleActivities.map(a=>a.id);
    const eligibleEnrollments=activeEnrollments.filter(enrollment =>
      eligibleActivities.some(activity =>
        activity.class_id
          ? activity.class_id===enrollment.class_id
          : activity.module_id
            ? moduleReleases.some(release=>release.activity_id===activity.id&&release.class_id===enrollment.class_id)
            : releases.some(release=>release.unit_id===relationOne(activity.unit_version)?.unit_id&&release.class_id===enrollment.class_id),
      ),
    );
    const enrollmentIds=eligibleEnrollments.map(enrollment=>enrollment.id);
    if(!activityIds.length||!enrollmentIds.length)return {enrollments:activeEnrollments,activities:[],items:[],responses:[],evaluations:[],releases,moduleReleases};
    const [items,responses]=await Promise.all([
      supabase.from("activity_items").select("id,activity_id,prompt,context,position").in("activity_id",activityIds).order("position"),
      supabase.from("student_responses").select("id,enrollment_id,activity_id,response_text,attempt_number,submitted_at").in("activity_id",activityIds).in("enrollment_id",enrollmentIds).order("submitted_at"),
    ]);
    if(items.error)throw items.error;if(responses.error)throw responses.error;
    const responseRows=(responses.data??[]) as Response[];
    const responseIds=responseRows.map(r=>r.id);
    const evaluationsQuery=responseIds.length?await supabase.from("evaluation_attempts").select("id,response_id,result,feedback,published_at,created_at").in("response_id",responseIds).not("published_at","is",null).order("created_at",{ascending:false}):{data:[],error:null};
    if(evaluationsQuery.error)throw evaluationsQuery.error;
    return {enrollments:activeEnrollments,activities:eligibleActivities,items:(items.data??[]) as Item[],responses:responseRows,evaluations:(evaluationsQuery.data??[]) as Evaluation[],releases,moduleReleases};
  },30000);
  const visibleActivities=useMemo(()=>data?.activities??[],[data?.activities]);
  function openNotifiedFeedback(notification: NotificationRow) {
    if (!data || notification.related_entity_type !== "evaluation_attempt" || !notification.related_entity_id) return;
    const evaluation = data.evaluations.find(item => item.id === notification.related_entity_id);
    const response = evaluation ? data.responses.find(item => item.id === evaluation.response_id) : undefined;
    if (!response) return;
    const target = document.getElementById(`student-activity-${response.activity_id}-${response.enrollment_id}`);
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    target?.focus({ preventScroll: true });
  }
  return <main className="student-learning">
    <header className="student-learning__header">
      <div><span className="section-heading__eyebrow">BUDDY CLASS · ÁREA DO ALUNO</span><h1>Olá, {fullName.split(/\s+/)[0]}.</h1><p>Atividades liberadas pelo professor e suas devolutivas.</p></div>
      <div className="student-learning__actions"><NotificationCenter onSelect={openNotifiedFeedback}/><button className="icon-button" type="button" onClick={onSignOut} aria-label="Sair da conta"><i className="fa-solid fa-arrow-right-from-bracket"/></button></div>
    </header>
    {isLoading?<ListSkeleton rows={4}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Área do aluno",error)}</p>:!data?.enrollments.length?<div className="student-empty-panel"><EmptyState icon="fa-user-clock" title="Sua conta ainda não está vinculada a uma turma" description="Seu acesso está ativo. O professor precisa vincular sua conta a uma turma; quando liberar atividades, elas aparecerão aqui."/></div>:visibleActivities.length===0?<div className="student-empty-panel"><EmptyState icon="fa-list-check" title="Nenhuma atividade liberada" description="Não há atividades disponibilizadas para suas turmas no momento. Quando o professor liberar uma atividade, ela aparecerá aqui."/></div>:
      <section className="student-activity-list">
        <div className="student-learning__section-title"><div><span className="section-heading__eyebrow">SEU CONTEÚDO</span><h2>Atividades</h2></div><span className="page-count">{visibleActivities.length}</span></div>
        {visibleActivities.flatMap(activity=>
          data.enrollments
            .filter(enrollment=>activity.class_id
              ? activity.class_id===enrollment.class_id
              : activity.module_id
                ? data.moduleReleases.some(release=>release.activity_id===activity.id&&release.class_id===enrollment.class_id)
                : data.releases.some(release=>release.unit_id===relationOne(activity.unit_version)?.unit_id&&release.class_id===enrollment.class_id))
            .map(enrollment=><StudentActivity key={activity.id+enrollment.id} activity={activity} enrollmentId={enrollment.id} items={data.items.filter(i=>i.activity_id===activity.id)} responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}/>)
        )}
      </section>}
  </main>;
}
