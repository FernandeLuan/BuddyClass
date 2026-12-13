import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { NotificationCenter } from "../../../../components/notifications/NotificationCenter";

type Enrollment={id:string;class_id:string;class:{name:string}[]|null};
type Release={id:string;class_id:string;unit_id:string;unit:{id:string;title:string;current_version_id:string|null}[]|null};
type Item={id:string;item_type:string;prompt:string;context:string|null;position:number};
type Activity={id:string;unit_version_id:string;title:string;instructions:string;activity_type:string;due_at:string|null;activity_items:Item[]};
type Evaluation={id:string;result:string;feedback:string;evaluator:string;published_at:string|null;created_at:string};
type Response={id:string;enrollment_id:string;activity_id:string;response_text:string;attempt_number:number;submitted_at:string;evaluation_attempts:Evaluation[]|null};
type Data={enrollments:Enrollment[];releases:Release[];activities:Activity[];responses:Response[]};

export function StudentHomePage({fullName,onSignOut}:{fullName:string;onSignOut:()=>void}){
 const [data,setData]=useState<Data|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [answers,setAnswers]=useState<Record<string,Record<string,string>>>({});const [busy,setBusy]=useState<string|null>(null);const [notice,setNotice]=useState("");
 async function load(){
  if(!supabase){setError("Supabase não configurado.");setLoading(false);return;}setLoading(true);setError("");
  try{
   const {data:auth}=await supabase.auth.getUser();const user=auth.user;if(!user)throw new Error("Sessão expirada.");
   const {data:enrollRaw,error:enrollError}=await supabase.from("enrollments").select("id,class_id,class:classes(name)").eq("student_id",user.id).eq("status","active");
   if(enrollError)throw enrollError;const enrollments=(enrollRaw??[]) as unknown as Enrollment[];const classIds=enrollments.map(e=>e.class_id);const enrollmentIds=enrollments.map(e=>e.id);
   if(!classIds.length){setData({enrollments,releases:[],activities:[],responses:[]});return;}
   const {data:releaseRaw,error:releaseError}=await supabase.from("unit_releases").select("id,class_id,unit_id,unit:units(id,title,current_version_id)").in("class_id",classIds);
   if(releaseError)throw releaseError;const releases=(releaseRaw??[]) as unknown as Release[];
   const versionIds=[...new Set(releases.flatMap(r=>r.unit?.[0]?.current_version_id?[r.unit[0].current_version_id]:[]))];
   const [a,r]=await Promise.all([
    versionIds.length?supabase.from("activities").select("id,unit_version_id,title,instructions,activity_type,due_at,activity_items(id,item_type,prompt,context,position)").in("unit_version_id",versionIds).eq("active",true).order("position") : Promise.resolve({data:[],error:null}),
    enrollmentIds.length?supabase.from("student_responses").select("id,enrollment_id,activity_id,response_text,attempt_number,submitted_at,evaluation_attempts(id,result,feedback,evaluator,published_at,created_at)").in("enrollment_id",enrollmentIds).order("submitted_at",{ascending:false}):Promise.resolve({data:[],error:null})
   ]);
   if(a.error)throw a.error;if(r.error)throw r.error;
   setData({enrollments,releases,activities:(a.data??[]) as unknown as Activity[],responses:(r.data??[]) as unknown as Response[]});
  }catch(e){setError(describeSupabaseError("Área do aluno",e));}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const enrollmentMap=useMemo(()=>new Map((data?.enrollments??[]).map(e=>[e.class_id,e])),[data]);
 const latest=(activityId:string,enrollmentId:string)=>(data?.responses??[]).filter(r=>r.activity_id===activityId&&r.enrollment_id===enrollmentId).sort((a,b)=>b.attempt_number-a.attempt_number)[0];
 const tasks=(data?.releases??[]).flatMap(release=>{const unit=release.unit?.[0];const enrollment=enrollmentMap.get(release.class_id);if(!unit?.current_version_id||!enrollment)return[];return(data?.activities??[]).filter(a=>a.unit_version_id===unit.current_version_id).map(activity=>({unit,enrollment,activity}));});
 async function submit(activity:Activity,enrollmentId:string){
  if(!supabase)return;const prev=latest(activity.id,enrollmentId);const published=prev?.evaluation_attempts?.some(e=>e.published_at);
  if(prev&&!published){setNotice("Sua resposta está aguardando a correção do professor.");return;}
  const items=activity.activity_items??[];const response=items.length?JSON.stringify(items.map(item=>({item_id:item.id,prompt:item.prompt,answer:answers[activity.id]?.[item.id]??""}))):"";
  if(!items.length||items.some(i=>!(answers[activity.id]?.[i.id]??"").trim())){setNotice("Preencha todos os itens antes de enviar.");return;}
  setBusy(activity.id);setNotice("");
  try{const {error}=await supabase.rpc("submit_student_response",{p_enrollment_id:enrollmentId,p_activity_id:activity.id,p_response_text:response});if(error)throw error;setAnswers(old=>({...old,[activity.id]:{}}));setNotice("Resposta enviada. Você receberá uma notificação após a correção.");await load();}
  catch(e){setNotice(describeSupabaseError("Envio da atividade",e));}finally{setBusy(null);}
 }
 return <main className="student-learning"><header className="student-learning__header"><div><span className="section-heading__eyebrow">BUDDY CLASS</span><h1>Olá, {fullName.split(/\s+/)[0]}!</h1><p>Sua área de aprendizagem</p></div><div className="student-learning__actions"><NotificationCenter/><button type="button" className="icon-button" onClick={onSignOut} aria-label="Sair"><i className="fa-solid fa-arrow-right-from-bracket"/></button></div></header>
  {notice?<p className="inline-error" role="status">{notice}</p>:null}{error?<p className="inline-error" role="alert">{error}</p>:null}
  {loading?<ListSkeleton rows={4}/>:!tasks.length?<section className="feature-panel"><EmptyState icon="fa-book-open" title="Nenhuma atividade liberada" description="Quando o professor liberar uma unidade para sua turma, suas preparações aparecerão aqui."/></section>:
   <div className="student-learning__list">{tasks.map(({unit,enrollment,activity})=>{const prev=latest(activity.id,enrollment.id);const evaluation=prev?.evaluation_attempts?.find(e=>e.published_at);const waiting=Boolean(prev&&!evaluation);return <article className="feature-panel student-task" key={activity.id}><div className="student-task__heading"><div><span className="section-heading__eyebrow">{unit.title}</span><h2>{activity.title}</h2></div><span className="status-pill">{evaluation?"Corrigida":waiting?"Aguardando":"Pendente"}</span></div><p>{activity.instructions}</p>
    {(activity.activity_items??[]).map(item=><label className="student-task__item" key={item.id}><span>{item.prompt}</span>{item.context?<small>{item.context}</small>:null}<input value={answers[activity.id]?.[item.id]??""} disabled={waiting} onChange={e=>setAnswers(old=>({...old,[activity.id]:{...old[activity.id],[item.id]:e.target.value}}))} placeholder="Digite sua resposta"/></label>)}
    {evaluation?<div className="student-feedback"><strong>Feedback do professor</strong><span>{evaluation.result==="correct"?"Correto":evaluation.result==="almost"?"Quase lá":"Vamos revisar"}</span><p>{evaluation.feedback}</p></div>:null}
    {waiting?<p className="student-task__waiting">Sua resposta foi enviada e está aguardando correção.</p>:<Button type="button" isLoading={busy===activity.id} loadingLabel="Enviando..." onClick={()=>void submit(activity,enrollment.id)}>{prev?"Enviar nova tentativa":"Enviar preparação"}</Button>}
   </article>})}</div>}
 </main>;
}
