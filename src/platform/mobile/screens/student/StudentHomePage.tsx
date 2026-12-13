import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { NotificationCenter } from "../../../../components/notifications/NotificationCenter";

type Enrollment = { id: string; class_id: string; class: { name: string }[] | null };
type Release = { id: string; class_id: string; unit_id: string; unit: { id: string; title: string; current_version_id: string | null }[] | null };
type Activity = { id: string; unit_version_id: string; title: string; instructions: string; activity_type: string; content: { items?: string[] }; };
type Evaluation = { id: string; result: string; feedback: string; evaluator: string; created_at: string };
type Response = { id: string; enrollment_id: string; activity_id: string; response_text: string; attempt_number: number; submitted_at: string; evaluation_attempts: Evaluation[] | null };
type LearningData = { enrollments: Enrollment[]; releases: Release[]; activities: Activity[]; responses: Response[]; preparations: { enrollment_id: string; unit_id: string; completed_at: string | null }[] };

export function StudentHomePage({ fullName, onSignOut }: { fullName: string; onSignOut: () => void }) {
  const [data, setData] = useState<LearningData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<Record<string, Record<number, string>>>({});
  const [freeAnswers, setFreeAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  async function load() {
    if (!supabase) { setError("Supabase não configurado."); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) throw new Error("Sessão expirada. Entre novamente.");
      const { data: enrollmentsRaw, error: enrollError } = await supabase.from("enrollments")
        .select("id,class_id,class:classes(name)").eq("student_id", userId).eq("status", "active");
      if (enrollError) throw enrollError;
      const enrollments = (enrollmentsRaw ?? []) as unknown as Enrollment[];
      const classIds = enrollments.map(e=>e.class_id);
      const enrollmentIds = enrollments.map(e=>e.id);
      if (!classIds.length) { setData({ enrollments, releases:[], activities:[], responses:[], preparations:[] }); setLoading(false); return; }
      const { data: releaseRaw, error: releaseError } = await supabase.from("unit_releases")
        .select("id,class_id,unit_id,unit:units(id,title,current_version_id)")
        .in("class_id", classIds);
      if (releaseError) throw releaseError;
      const releases = (releaseRaw ?? []) as unknown as Release[];
      const versionIds = [...new Set(releases.flatMap(r=>r.unit?.[0]?.current_version_id ? [r.unit[0].current_version_id] : []))];
      const [activityRaw, responseRaw, prepRaw] = await Promise.all([
        versionIds.length ? supabase.from("activities").select("id,unit_version_id,title,instructions,activity_type,content").in("unit_version_id", versionIds).eq("active", true).order("position") : Promise.resolve({data:[],error:null}),
        enrollmentIds.length ? supabase.from("student_responses").select("id,enrollment_id,activity_id,response_text,attempt_number,submitted_at,evaluation_attempts(id,result,feedback,evaluator,created_at)").in("enrollment_id", enrollmentIds).order("submitted_at", {ascending:false}) : Promise.resolve({data:[],error:null}),
        enrollmentIds.length ? supabase.from("student_preparations").select("enrollment_id,unit_id,completed_at").in("enrollment_id", enrollmentIds) : Promise.resolve({data:[],error:null}),
      ]);
      if (activityRaw.error) throw activityRaw.error;
      if (responseRaw.error) throw responseRaw.error;
      if (prepRaw.error) throw prepRaw.error;
      setData({ enrollments, releases, activities:(activityRaw.data ?? []) as Activity[], responses:(responseRaw.data ?? []) as unknown as Response[], preparations:(prepRaw.data ?? []) as LearningData["preparations"] });
    } catch (e) { setError(describeSupabaseError("Carregamento da área de aprendizagem", e)); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ void load(); },[]);

  const enrollmentForClass = useMemo(()=>new Map((data?.enrollments ?? []).map(e=>[e.class_id,e])),[data]);
  const responseFor = (activityId:string,enrollmentId:string) => (data?.responses ?? []).filter(r=>r.activity_id===activityId && r.enrollment_id===enrollmentId).sort((a,b)=>b.attempt_number-a.attempt_number)[0];
  const allTasks = (data?.releases ?? []).flatMap(release=>{
    const unit=release.unit?.[0]; const enrollment=enrollmentForClass.get(release.class_id);
    if(!unit || !enrollment || !unit.current_version_id) return [];
    return (data?.activities ?? []).filter(a=>a.unit_version_id===unit.current_version_id).map(activity=>({release,unit,enrollment,activity}));
  });

  async function submit(activity:Activity,enrollmentId:string) {
    if(!supabase) return;
    const latest=responseFor(activity.id,enrollmentId);
    if(latest && !latest.evaluation_attempts?.length) { setNotice("Sua resposta está aguardando a correção do professor."); return; }
    const items=activity.content?.items ?? [];
    const responseText=items.length ? JSON.stringify(items.map((prompt,index)=>({prompt,answer:answers[activity.id]?.[index] ?? ""}))) : (freeAnswers[activity.id] ?? "");
    if(!responseText.trim() || (items.length && items.some((_,i)=>!(answers[activity.id]?.[i] ?? "").trim()))) { setNotice("Preencha todas as respostas antes de enviar."); return; }
    setBusy(activity.id); setNotice("");
    try {
      const { error: submitError }=await supabase.rpc("submit_student_response",{p_enrollment_id:enrollmentId,p_activity_id:activity.id,p_response_text:responseText});
      if(submitError) throw submitError;
      setAnswers(old=>({...old,[activity.id]:{}})); setFreeAnswers(old=>({...old,[activity.id]:""}));
      setNotice("Resposta enviada. Você receberá uma notificação quando a correção estiver disponível.");
      await load();
    } catch(e) { setNotice(describeSupabaseError("Envio da atividade",e)); }
    finally { setBusy(null); }
  }

  return <main className="student-learning">
    <header className="student-learning__header">
      <div><span className="section-heading__eyebrow">BUDDY CLASS</span><h1>Olá, {fullName.split(/\\s+/)[0]}!</h1><p>Sua área de aprendizagem</p></div>
      <div className="student-learning__actions"><NotificationCenter/><button type="button" className="icon-button" onClick={onSignOut} aria-label="Sair da conta"><i className="fa-solid fa-arrow-right-from-bracket"/></button></div>
    </header>
    {notice ? <p className="inline-error" role="status">{notice}</p> : null}
    {error ? <p className="inline-error" role="alert">{error}</p> : null}
    {loading ? <ListSkeleton rows={4}/> : !allTasks.length ?
      <section className="feature-panel"><EmptyState icon="fa-book-open" title="Nenhuma atividade liberada" description="Quando o professor liberar uma unidade para sua turma, a preparação e as atividades aparecerão aqui."/></section> :
      <div className="student-learning__list">{allTasks.map(({unit,enrollment,activity})=>{
        const latest=responseFor(activity.id,enrollment.id);
        const evaluation=latest?.evaluation_attempts?.[0];
        const items=activity.content?.items ?? [];
        return <article className="feature-panel student-task" key={activity.id}>
          <div className="student-task__heading"><div><span className="section-heading__eyebrow">{unit.title}</span><h2>{activity.title}</h2></div><span className="status-pill">{latest ? evaluation ? "Corrigida" : "Enviada" : "Pendente"}</span></div>
          <p>{activity.instructions}</p>
          {items.length ? <div className="student-task__items">{items.map((prompt,index)=><label key={index}><span>{prompt}</span><input value={answers[activity.id]?.[index] ?? ""} disabled={Boolean(latest && !evaluation)} onChange={e=>setAnswers(old=>({...old,[activity.id]:{...old[activity.id],[index]:e.target.value}}))} placeholder="Sua resposta em inglês"/></label>)}</div> :
            <textarea rows={4} value={freeAnswers[activity.id] ?? ""} disabled={Boolean(latest && !evaluation)} onChange={e=>setFreeAnswers(old=>({...old,[activity.id]:e.target.value}))} placeholder="Escreva sua resposta aqui..."/>}
          {evaluation ? <div className="student-feedback"><strong>Feedback do professor</strong><span>{evaluation.result==="correct"?"Correto":evaluation.result==="almost"?"Quase lá":"Vamos revisar"}</span><p>{evaluation.feedback}</p></div> : null}
          {latest && !evaluation ? <p className="student-task__waiting">Resposta enviada · aguardando correção.</p> : <Button type="button" isLoading={busy===activity.id} loadingLabel="Enviando..." onClick={()=>void submit(activity,enrollment.id)}>{latest ? "Enviar nova tentativa" : "Enviar atividade"}</Button>}
        </article>;
      })}</div>}
  </main>;
}
