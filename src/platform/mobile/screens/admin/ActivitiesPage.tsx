import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery } from "../../../../lib/queryCache";

type UnitVersion={id:string;unit_id:string;version_number:number;unit:{title:string;module_id:string}[]|null};
type ClassOption={id:string;name:string};
type Item={id:string;item_type:string;prompt:string;context:string|null;position:number;activity_item_keys:{expected_answer:string;alternate_answers:unknown;notes:string|null}[]|null};
type Activity={id:string;title:string;instructions:string;activity_type:string;unit_version_id:string;due_at:string|null;activity_items:Item[]};
type ResponseRow={id:string;activity_id:string;response_text:string;attempt_number:number;submitted_at:string;activity:{title:string;instructions:string;activity_items:Item[]}[]|null;enrollment:{student_id:string}[]|null;evaluation_attempts:{id:string;result:string;feedback:string;evaluator:string;published_at:string|null;ai_suggestion:unknown}[]|null};
type Student={id:string;full_name:string};

export function ActivitiesPage(){
 const {data,isLoading,error,refetch}=useCachedQuery<{versions:UnitVersion[];classes:ClassOption[];responses:ResponseRow[];students:Student[]}>("admin:pedagogical-queue",async()=>{
  if(!supabase)throw new Error("Supabase não configurado.");
  const [v,c,r]=await Promise.all([
   supabase.from("unit_versions").select("id,unit_id,version_number,unit:units(title,module_id)").order("published_at",{ascending:false}),
   supabase.from("classes").select("id,name").order("name"),
   supabase.from("student_responses").select("id,activity_id,response_text,attempt_number,submitted_at,activity:activities(title,instructions,activity_items(id,item_type,prompt,context,position,activity_item_keys(expected_answer,alternate_answers,notes))),enrollment:enrollments(student_id),evaluation_attempts(id,result,feedback,evaluator,published_at,ai_suggestion)").order("submitted_at",{ascending:false}).limit(100)
  ]);
  for(const q of [v,c,r])if(q.error)throw q.error;
  const ids=[...new Set((r.data??[]).flatMap((x:any)=>(x.enrollment??[]).map((e:any)=>e.student_id)))];
  const p=ids.length?await supabase.from("profiles").select("id,full_name").in("id",ids):{data:[],error:null};
  if(p.error)throw p.error;
  return {versions:(v.data??[]) as unknown as UnitVersion[],classes:(c.data??[]) as ClassOption[],responses:(r.data??[]) as unknown as ResponseRow[],students:(p.data??[]) as Student[]};
 },30000);
 const [title,setTitle]=useState("");const [instructions,setInstructions]=useState("");const [versionId,setVersionId]=useState("");const [classId,setClassId]=useState("");const [kind,setKind]=useState("preparation");const [itemLines,setItemLines]=useState("");const [dueAt,setDueAt]=useState("");
 const [creating,setCreating]=useState(false);const [selected,setSelected]=useState<ResponseRow|null>(null);const [result,setResult]=useState("review");const [feedback,setFeedback]=useState("");const [saving,setSaving]=useState(false);const [aiLoading,setAiLoading]=useState(false);const [notice,setNotice]=useState("");
 const students=useMemo(()=>new Map((data?.students??[]).map(s=>[s.id,s.full_name])),[data]);
 const pending=(data?.responses??[]).filter(r=>!r.evaluation_attempts?.some(e=>e.published_at));
 const name=(r:ResponseRow)=>students.get(r.enrollment?.[0]?.student_id??"")??"Aluno";
 async function createActivity(e:FormEvent){
  e.preventDefault();if(!supabase||!versionId||!classId)return;setCreating(true);setNotice("");
  try{
   const lines=itemLines.split("\n").map(x=>x.trim()).filter(Boolean);
   const items=lines.map(line=>{const [prompt,...rest]=line.split("|");const answer=rest.join("|").trim();if(!prompt.trim()||!answer)throw new Error("Use uma linha por item no formato: pergunta | resposta esperada.");return {item_type:kind==="preparation"?"vocabulary":kind==="assessment"?"sentence":"open",prompt:prompt.trim(),expected_answer:answer};});
   const {data:activityId,error:createError}=await supabase.rpc("create_activity_with_items",{p_unit_version_id:versionId,p_title:title.trim(),p_instructions:instructions.trim(),p_activity_type:kind,p_due_at:dueAt?new Date(dueAt).toISOString():null,p_items:items});
   if(createError)throw createError;
   const version=data?.versions.find(v=>v.id===versionId);if(!version)throw new Error("Versão da unidade não encontrada.");
   const {error:releaseError}=await supabase.rpc("release_unit_to_class",{p_unit_id:version.unit_id,p_class_id:classId});
   if(releaseError)throw releaseError;
   setTitle("");setInstructions("");setItemLines("");setDueAt("");setNotice("Atividade criada e unidade liberada individualmente para os alunos matriculados na turma.");
   await refetch();
  }catch(e){setNotice(describeSupabaseError("Criação da atividade",e));}
  finally{setCreating(false);}
 }
 async function suggestAI(){
  if(!supabase||!selected)return;setAiLoading(true);setNotice("");
  try{
   const a=selected.activity?.[0];const items=a?.activity_items??[];
   const expected=items.map(i=>({prompt:i.prompt,answer:i.activity_item_keys?.[0]?.expected_answer,alternatives:i.activity_item_keys?.[0]?.alternate_answers,notes:i.activity_item_keys?.[0]?.notes}));
   const {data:s,error}=await supabase.functions.invoke("suggest-evaluation",{body:{activityTitle:a?.title??"Atividade",instructions:a?.instructions??"",expectedAnswer:expected,response:selected.response_text}});
   if(error)throw error;if(s?.error)throw new Error(s.message??s.error);
   setResult(s.result);setFeedback(s.feedback+"\n\nCorreção sugerida: "+s.suggestedCorrection);
   setNotice("Sugestão gerada. Revise os critérios e o feedback antes de publicar.");
  }catch(e){setNotice(describeSupabaseError("Assistência por IA",e));}
  finally{setAiLoading(false);}
 }
 async function publish(e:FormEvent){
  e.preventDefault();if(!supabase||!selected||!feedback.trim())return;setSaving(true);setNotice("");
  try{
   const {data:auth}=await supabase.auth.getUser();if(!auth.user)throw new Error("Sessão expirada.");
   const {error}=await supabase.from("evaluation_attempts").insert({response_id:selected.id,result,feedback:feedback.trim(),evaluator:"teacher",created_by:auth.user.id,published_at:new Date().toISOString()});
   if(error)throw error;
   setSelected(null);setFeedback("");setNotice("Correção publicada. A notificação foi gerada automaticamente para o aluno.");await refetch();
  }catch(e){setNotice(describeSupabaseError("Publicação da correção",e));}
  finally{setSaving(false);}
 }
 return <section className="feature-page"><PageTitle title="Atividades" count={pending.length} countLabel="para corrigir"/>
  {notice?<p className="inline-error" role="status">{notice}</p>:null}
  <div className="classes-layout">
   <form className="feature-panel form-panel" onSubmit={createActivity}>
    <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-file-circle-plus"/></span><div><h2>Nova atividade</h2></div></div>
    <label htmlFor="activity-title">Título</label><input id="activity-title" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={160}/>
    <label htmlFor="activity-instructions">Instruções</label><textarea id="activity-instructions" rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)} required/>
    <label htmlFor="activity-kind">Objetivo pedagógico</label><select id="activity-kind" value={kind} onChange={e=>setKind(e.target.value)}><option value="preparation">Preparação pré-aula</option><option value="practice">Prática</option><option value="assessment">Avaliação</option></select>
    <label htmlFor="activity-items">Itens individuais (uma linha por item: pergunta | resposta esperada)</label><textarea id="activity-items" rows={6} value={itemLines} onChange={e=>setItemLines(e.target.value)} required placeholder={"book | livro\nwindow | janela\nI study English. | Eu estudo inglês."}/>
    <label htmlFor="activity-version">Unidade</label><select id="activity-version" value={versionId} onChange={e=>setVersionId(e.target.value)} required><option value="">Selecione uma unidade</option>{(data?.versions??[]).map(v=><option key={v.id} value={v.id}>{v.unit?.[0]?.title??"Unidade"} · v{v.version_number}</option>)}</select>
    <label htmlFor="activity-class">Liberar para turma</label><select id="activity-class" value={classId} onChange={e=>setClassId(e.target.value)} required><option value="">Selecione uma turma</option>{(data?.classes??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <label htmlFor="activity-due">Prazo (opcional)</label><input id="activity-due" type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)}/>
    <Button type="submit" isLoading={creating} loadingLabel="Criando...">Criar e liberar</Button>
   </form>
   <section className="feature-panel"><div className="panel-heading"><div><span className="section-heading__eyebrow">RESPOSTAS INDIVIDUAIS</span><h2>Fila de correção</h2></div><span className="page-count">{pending.length}</span></div>
    {isLoading?<ListSkeleton rows={4}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Fila de correção",error)}</p>:!pending.length?<EmptyState icon="fa-check-circle" title="Nenhuma resposta pendente" description="As respostas de cada aluno aparecerão aqui individualmente."/>:
     <div className="student-list">{pending.map(r=><button type="button" className="student-row activity-response-row" key={r.id} onClick={()=>{setSelected(r);setFeedback("");setNotice("");}}><span className="student-row__avatar"><i className="fa-solid fa-file-pen"/></span><span className="student-row__copy"><strong>{name(r)}</strong><small>{r.activity?.[0]?.title??"Atividade"} · Tentativa {r.attempt_number} · {new Date(r.submitted_at).toLocaleDateString("pt-BR")}</small></span><span className="status-pill">Corrigir</span></button>)}</div>}
   </section>
  </div>
  {selected?<section className="feature-panel evaluation-panel"><div className="panel-heading"><div><span className="section-heading__eyebrow">CORREÇÃO INDIVIDUAL</span><h2>{name(selected)}</h2></div><button type="button" className="icon-button" onClick={()=>setSelected(null)} aria-label="Fechar"><i className="fa-solid fa-xmark"/></button></div>
   <p><strong>{selected.activity?.[0]?.title}</strong></p><p>{selected.activity?.[0]?.instructions}</p>
   {(selected.activity?.[0]?.activity_items??[]).map(i=><div className="student-answer" key={i.id}><span>{i.item_type==="vocabulary"?"VOCABULÁRIO":"ITEM"} · {i.prompt}</span><p>{i.context??""}</p><small>Resposta esperada: {i.activity_item_keys?.[0]?.expected_answer??"—"}</small></div>)}
   <div className="student-answer"><span>RESPOSTA ENVIADA</span><p>{selected.response_text}</p></div>
   <Button type="button" variant="secondary" isLoading={aiLoading} loadingLabel="Analisando..." onClick={suggestAI}>Sugerir correção com IA</Button>
   <form className="form-panel" onSubmit={publish}><label htmlFor="evaluation-result">Resultado</label><select id="evaluation-result" value={result} onChange={e=>setResult(e.target.value)}><option value="correct">Correto</option><option value="almost">Quase lá</option><option value="review">Precisa revisar</option></select><label htmlFor="evaluation-feedback">Feedback final</label><textarea id="evaluation-feedback" rows={6} value={feedback} onChange={e=>setFeedback(e.target.value)} required maxLength={6000}/><Button type="submit" isLoading={saving} loadingLabel="Publicando...">Publicar correção e notificar aluno</Button></form>
  </section>:null}
 </section>;
}
