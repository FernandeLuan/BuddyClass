import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

type Related<T> = T | T[] | null;
type Item = { id:string; activity_id:string; item_type:string; prompt:string; context:string|null; position:number; answer_key:Related<{expected_answer:string;notes:string|null}> };
type ActivityDetail = {title:string;instructions:string;activity_phase:string;activity_items:Item[]};
type ResponseRow = {
  id:string; activity_id:string; enrollment_id:string; response_text:string; attempt_number:number; submitted_at:string;
  activity:Related<ActivityDetail>;
  enrollment:Related<{student_id:string}>;
  evaluation_attempts:{id:string;evaluator:string;published_at:string|null;result:string;feedback:string;created_at:string}[]|null;
};
type DraftItem = { item_type:"vocabulary"|"sentence"|"open"; prompt:string; context:string; expected_answer:string; notes:string };
type Data = {
  versions:{id:string;unit_id:string;version_number:number;unit:Related<{title:string}>}[];
  classes:{id:string;name:string}[];
  activities:{id:string;title:string;activity_type:string;activity_phase:string}[];
  responses:ResponseRow[];
  students:{id:string;full_name:string}[];
};
function answersFrom(text:string):Record<string,string>{
  try{const value=JSON.parse(text) as unknown;if(value&&typeof value==="object"&&!Array.isArray(value))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,String(v??"")]))}catch{/* legacy raw answer */}
  return {answer:text};
}
function relationOne<T>(value:Related<T>|undefined):T|undefined{
  if(Array.isArray(value))return value[0] as T|undefined;
  return value as T|undefined;
}

export function ActivitiesPage(){
  // Load the form's required data separately so response history cannot block it.
  const {data:builderData,isLoading:builderLoading,error:builderError,refetch:refetchBuilder}=useCachedQuery<Pick<Data,"versions"|"classes"|"activities">>("admin:activities:builder",async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const [versions,classes,activities]=await Promise.all([
      supabase.from("unit_versions").select("id,unit_id,version_number,unit:units!unit_versions_unit_id_fkey(title)").order("published_at",{ascending:false}),
      supabase.from("classes").select("id,name").order("name"),
      supabase.from("activities").select("id,title,activity_type,activity_phase").order("position"),
    ]);
    for(const q of [versions,classes,activities])if(q.error)throw q.error;
    return {versions:(versions.data??[]) as unknown as Data["versions"],classes:(classes.data??[]) as Data["classes"],activities:(activities.data??[]) as Data["activities"]};
  },30000);

  // Fetch response history in flat, bounded queries instead of one deep PostgREST join.
  const {data,isLoading,error,refetch}=useCachedQuery<Data>("admin:activities:responses",async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const responseQuery=await supabase.from("student_responses")
      .select("id,activity_id,enrollment_id,response_text,attempt_number,submitted_at")
      .order("submitted_at",{ascending:false}).limit(150);
    if(responseQuery.error)throw responseQuery.error;
    const base=responseQuery.data??[];
    if(!base.length)return {versions:[],classes:[],activities:[],responses:[],students:[]};
    const responseIds=[...new Set(base.map(r=>r.id))];
    const activityIds=[...new Set(base.map(r=>r.activity_id))];
    const enrollmentIds=[...new Set(base.map(r=>r.enrollment_id))];
    const [activitiesQ,enrollmentsQ,evaluationsQ,itemsQ]=await Promise.all([
      supabase.from("activities").select("id,title,instructions,activity_phase").in("id",activityIds),
      supabase.from("enrollments").select("id,student_id").in("id",enrollmentIds),
      supabase.from("evaluation_attempts").select("id,response_id,evaluator,published_at,result,feedback,created_at").in("response_id",responseIds).order("created_at",{ascending:false}),
      supabase.from("activity_items").select("id,activity_id,item_type,prompt,context,position").in("activity_id",activityIds).order("position"),
    ]);
    for(const q of [activitiesQ,enrollmentsQ,evaluationsQ,itemsQ])if(q.error)throw q.error;
    const itemRows=itemsQ.data??[];
    const itemIds=itemRows.map(item=>item.id);
    const keysQ=itemIds.length
      ? await supabase.from("activity_item_keys").select("activity_item_id,expected_answer,notes").in("activity_item_id",itemIds)
      : {data:[],error:null};
    if(keysQ.error)throw keysQ.error;
    const keyByItem=new Map((keysQ.data??[]).map(key=>[key.activity_item_id,{expected_answer:key.expected_answer,notes:key.notes}]));
    const itemsByActivity=new Map<string,Item[]>();
    for(const item of itemRows){
      const list=itemsByActivity.get(item.activity_id)??[];
      list.push({...item,answer_key:keyByItem.get(item.id)??null} as Item);
      itemsByActivity.set(item.activity_id,list);
    }
    const activityById=new Map((activitiesQ.data??[]).map(activity=>[activity.id,{
      ...activity,activity_items:itemsByActivity.get(activity.id)??[],
    } as ActivityDetail]));
    const enrollmentById=new Map((enrollmentsQ.data??[]).map(enrollment=>[enrollment.id,{student_id:enrollment.student_id}]));
    const evaluationsByResponse=new Map<string,ResponseRow["evaluation_attempts"]>();
    for(const evaluation of (evaluationsQ.data??[])){
      const list=evaluationsByResponse.get(evaluation.response_id)??[];
      list.push(evaluation);
      evaluationsByResponse.set(evaluation.response_id,list);
    }
    const responses=(base??[]).map(r=>({
      ...r,
      activity:activityById.get(r.activity_id)??null,
      enrollment:enrollmentById.get(r.enrollment_id)??null,
      evaluation_attempts:evaluationsByResponse.get(r.id)??[],
    })) as ResponseRow[];
    const studentIds=[...new Set((enrollmentsQ.data??[]).map(enrollment=>enrollment.student_id))];
    const profiles=studentIds.length
      ? await supabase.from("profiles").select("id,full_name").in("id",studentIds)
      : {data:[],error:null};
    if(profiles.error)throw profiles.error;
    return {versions:[],classes:[],activities:[],responses,students:(profiles.data??[]) as Data["students"]};
  },30000);
  const [title,setTitle]=useState(""); const [instructions,setInstructions]=useState(""); const [versionId,setVersionId]=useState(""); const [classId,setClassId]=useState(""); const [activityType,setActivityType]=useState("word_bank"); const [activityPhase,setActivityPhase]=useState("preparation"); const [dueAt,setDueAt]=useState("");
  const [items,setItems]=useState<DraftItem[]>([{item_type:"vocabulary",prompt:"",context:"",expected_answer:"",notes:""}]);
  const [creating,setCreating]=useState(false); const [selected,setSelected]=useState<ResponseRow|null>(null); const [result,setResult]=useState("review"); const [feedback,setFeedback]=useState(""); const [saving,setSaving]=useState(false); const [aiLoading,setAiLoading]=useState(false); const [notice,setNotice]=useState(""); const [isError,setIsError]=useState(false);
  const students=useMemo(()=>new Map((data?.students??[]).map(s=>[s.id,s.full_name])),[data?.students]);
  const pending=(data?.responses??[]).filter(r=>!r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const reviewed=(data?.responses??[]).filter(r=>r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const preparations=(data?.responses??[]).filter(r=>relationOne(r.activity)?.activity_phase==="preparation");
  const [queueTab,setQueueTab]=useState<"pending"|"reviewed"|"preparations">("pending");
  const queueRows=queueTab==="pending"?pending:queueTab==="reviewed"?reviewed:preparations;
  const studentName=(r:ResponseRow)=>students.get(relationOne(r.enrollment)?.student_id??"")??"Aluno";
  const selectedActivity=selected?relationOne(selected.activity):undefined;
  const selectedEvaluation=selected?.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at))??null;
  function updateItem(index:number,patch:Partial<DraftItem>){setItems(current=>current.map((item,i)=>i===index?{...item,...patch}:item))}
  async function createActivity(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!versionId||!classId)return;
    setCreating(true);setNotice("");setIsError(false);
    try{
      if(items.some(i=>!i.prompt.trim()||!i.expected_answer.trim()))throw new Error("Preencha o enunciado e o gabarito de todos os itens.");
      const version=builderData?.versions.find(v=>v.id===versionId);if(!version)throw new Error("Selecione uma unidade válida.");
      const released=await supabase.rpc("release_unit_to_class",{p_unit_id:version.unit_id,p_class_id:classId});if(released.error)throw released.error;
      const created=await supabase.rpc("create_activity_with_items",{p_unit_version_id:versionId,p_title:title.trim(),p_instructions:instructions.trim(),p_activity_type:activityType,p_activity_phase:activityPhase,p_due_at:dueAt?new Date(dueAt).toISOString():null,p_items:items.map(i=>({item_type:i.item_type,prompt:i.prompt.trim(),context:i.context.trim()||null,expected_answer:i.expected_answer.trim(),notes:i.notes.trim()||null}))});
      if(created.error)throw created.error;
      setTitle("");setInstructions("");setDueAt("");setItems([{item_type:"vocabulary",prompt:"",context:"",expected_answer:"",notes:""}]);
      invalidateCachedQueries("student:learning:");invalidateCachedQueries("home:dashboard:");invalidateCachedQueries("admin:activities:builder");await Promise.all([refetchBuilder(),refetch().catch(()=>undefined)]);setNotice("Atividade criada e liberada para a turma.");
    }catch(e){setNotice(describeSupabaseError("Criação da atividade",e));setIsError(true)}finally{setCreating(false)}
  }
  async function suggestWithAI(){
    if(!supabase||!selected)return;setAiLoading(true);setNotice("");setIsError(false);
    try{
      const {data:response,error:fnError}=await supabase.functions.invoke("suggest-evaluation",{body:{response_id:selected.id}});
      if(fnError)throw fnError;if(response?.error)throw new Error(response.message??response.error);
      const suggestion=response?.suggestion;if(!suggestion||!["correct","almost","review"].includes(suggestion.result)||typeof suggestion.feedback!=="string")throw new Error("Resposta inválida da IA.");
      const detail=Array.isArray(suggestion.item_feedback)?suggestion.item_feedback.map((i:{feedback?:string;suggested_answer?:string},n:number)=>`${n+1}. ${i.feedback??""}${i.suggested_answer?"\nSugestão: "+i.suggested_answer:""}`).join("\n\n"):"";
      setResult(suggestion.result);setFeedback(suggestion.feedback+(detail?"\n\nAnálise por item:\n"+detail:""));setNotice("Sugestão gerada. Revise antes de enviar.");
    }catch(e){setNotice(describeSupabaseError("Sugestão da IA",e));setIsError(true)}finally{setAiLoading(false)}
  }
  async function publish(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!selected||!feedback.trim())return;setSaving(true);setNotice("");setIsError(false);
    try{
      const {data:auth,error:authError}=await supabase.auth.getUser();if(authError||!auth.user)throw new Error("Sessão expirada.");
      const {error:insertError}=await supabase.from("evaluation_attempts").insert({response_id:selected.id,result,feedback:feedback.trim(),evaluator:"teacher",created_by:auth.user.id,published_at:new Date().toISOString()});
      if(insertError)throw insertError;setSelected(null);setFeedback("");invalidateCachedQueries("home:dashboard:");await refetch();setNotice("Correção enviada. O aluno receberá uma notificação.");
    }catch(e){setNotice(describeSupabaseError("Envio da correção",e));setIsError(true)}finally{setSaving(false)}
  }
  return <section className="feature-page">
    <PageTitle title="Atividades" count={pending.length} countLabel="para corrigir"/>
    {notice?<p className={isError?"inline-error":"inline-success"} role="status">{notice}</p>:null}
    {builderError?<p className="inline-error" role="alert">{describeSupabaseError("Carregamento do formulário",builderError)}</p>:null}
    <div className="activities-layout">
      <form className="feature-panel activity-builder" onSubmit={createActivity}>
        <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-file-circle-plus"/></span><div><h2>Nova atividade</h2><small>O aluno responde a cada item individualmente.</small></div></div>
        <label htmlFor="activity-title">Título</label><input id="activity-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} required/>
        <label htmlFor="activity-instructions">Instruções</label><textarea id="activity-instructions" rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={6000} required placeholder="Ex.: traduza cada palavra e depois as frases."/>
        <label htmlFor="activity-phase">Etapa pedagógica</label><select id="activity-phase" value={activityPhase} onChange={e=>setActivityPhase(e.target.value)}><option value="preparation">Preparação pré-aula</option><option value="live_class">Durante a aula</option><option value="assessment">Avaliação</option><option value="review">Revisão</option></select>
        <label htmlFor="activity-type">Formato</label><select id="activity-type" value={activityType} onChange={e=>setActivityType(e.target.value)}><option value="word_bank">Banco de palavras</option><option value="translation">Tradução</option><option value="sentence_building">Construção de frases</option><option value="question_answer">Perguntas e respostas</option><option value="listening">Listening</option><option value="conversation">Conversação</option><option value="review">Revisão</option></select>
        <label htmlFor="activity-version">Unidade</label><select id="activity-version" value={versionId} onChange={e=>setVersionId(e.target.value)} required><option value="">Selecione</option>{(builderData?.versions??[]).map(v=><option key={v.id} value={v.id}>{relationOne(v.unit)?.title??"Unidade"} · v{v.version_number}</option>)}</select>
        <label htmlFor="activity-class">Turma</label><select id="activity-class" value={classId} onChange={e=>setClassId(e.target.value)} required><option value="">Selecione</option>{(builderData?.classes??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <label htmlFor="activity-due">Prazo (opcional)</label><input id="activity-due" type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)}/>
        <div className="activity-items-heading"><strong>Itens e gabarito privado</strong><button type="button" className="text-button" onClick={()=>setItems(v=>v.length<30?[...v,{item_type:"vocabulary",prompt:"",context:"",expected_answer:"",notes:""}]:v)} disabled={items.length>=30}><i className="fa-solid fa-plus"/> Adicionar</button></div>
        {items.map((item,index)=><article className="activity-item-editor" key={index}>
          <div className="activity-item-editor__top"><strong>Item {index+1}</strong>{items.length>1?<button className="text-button" type="button" onClick={()=>setItems(v=>v.filter((_,i)=>i!==index))}>Remover</button>:null}</div>
          <label htmlFor={`item-kind-${index}`}>Tipo</label><select id={`item-kind-${index}`} value={item.item_type} onChange={e=>updateItem(index,{item_type:e.target.value as DraftItem["item_type"]})}><option value="vocabulary">Palavra / vocabulário</option><option value="sentence">Frase</option><option value="open">Resposta livre</option></select>
          <label htmlFor={`item-prompt-${index}`}>Enunciado</label><input id={`item-prompt-${index}`} value={item.prompt} onChange={e=>updateItem(index,{prompt:e.target.value})} maxLength={2000} required/>
          <label htmlFor={`item-context-${index}`}>Contexto ou dica (opcional)</label><input id={`item-context-${index}`} value={item.context} onChange={e=>updateItem(index,{context:e.target.value})} maxLength={500}/>
          <label htmlFor={`item-answer-${index}`}>Resposta esperada (só o professor vê)</label><textarea id={`item-answer-${index}`} rows={2} value={item.expected_answer} onChange={e=>updateItem(index,{expected_answer:e.target.value})} maxLength={4000} required/>
          <label htmlFor={`item-notes-${index}`}>Critério de correção (opcional)</label><input id={`item-notes-${index}`} value={item.notes} onChange={e=>updateItem(index,{notes:e.target.value})} maxLength={1000}/>
        </article>)}
        <Button type="submit" isLoading={creating} loadingLabel="Criando..." disabled={!builderData?.versions.length||!builderData?.classes.length}>Criar e liberar atividade</Button>
        {!builderLoading&&(!builderData?.versions.length||!builderData?.classes.length)?<p className="form-hint">Cadastre ao menos uma unidade e uma turma antes de criar atividades.</p>:null}
      </form>
      <section className="feature-panel">
        <div className="panel-heading"><div><span className="section-heading__eyebrow">RESPOSTAS INDIVIDUAIS</span><h2>{queueTab==="pending"?"Para corrigir":queueTab==="reviewed"?"Correções enviadas":"Preparações recebidas"}</h2></div><span className="page-count">{queueRows.length}</span></div>
        <div className="activity-queue-tabs" role="group" aria-label="Filtrar respostas">
          <button type="button" className={queueTab==="pending"?"is-active":""} aria-pressed={queueTab==="pending"} onClick={()=>{setQueueTab("pending");setSelected(null)}}>Pendentes ({pending.length})</button>
          <button type="button" className={queueTab==="reviewed"?"is-active":""} aria-pressed={queueTab==="reviewed"} onClick={()=>{setQueueTab("reviewed");setSelected(null)}}>Enviadas ({reviewed.length})</button>
          <button type="button" className={queueTab==="preparations"?"is-active":""} aria-pressed={queueTab==="preparations"} onClick={()=>{setQueueTab("preparations");setSelected(null)}}>Preparações ({preparations.length})</button>
        </div>
        {isLoading?<ListSkeleton rows={4}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Fila de correção",error)}</p>:queueRows.length===0?<EmptyState icon={queueTab==="pending"?"fa-check-circle":"fa-inbox"} title={queueTab==="pending"?"Nenhuma resposta pendente":queueTab==="reviewed"?"Nenhuma correção enviada":"Nenhuma preparação recebida"} description={queueTab==="pending"?"As respostas recebidas dos alunos aparecerão aqui.":queueTab==="reviewed"?"As devolutivas publicadas ficam disponíveis aqui para consulta durante e depois das aulas.":"As preparações enviadas pela turma aparecerão aqui para consulta antes e durante a aula."}/>:
        <div className="student-list">{queueRows.map(r=>{
          const published=r.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at));
          return <button type="button" className="student-row activity-response-row" key={r.id} onClick={()=>{setSelected(r);setFeedback(published?.feedback??"");setNotice("");setResult(published?.result??"review")}}>
            <span className="student-row__avatar"><i className={published?"fa-solid fa-check":"fa-solid fa-file-pen"}/></span><span className="student-row__copy"><strong>{studentName(r)}</strong><small>{relationOne(r.activity)?.title??"Atividade"} · Tentativa {r.attempt_number} · {new Date(r.submitted_at).toLocaleDateString("pt-BR")}</small></span><span className={published?"status-pill status-pill--active":"status-pill"}>{published?"Enviada":"Corrigir"}</span>
          </button>;
        })}</div>}
        <div className="activity-created-list"><strong>Respostas recentes</strong>
          {(data?.responses??[]).slice(0,30).map(r=><button type="button" className="activity-created-row activity-created-row--button" key={r.id} onClick={()=>{setSelected(r);setFeedback("");setNotice("");}}>
            <span>{studentName(r)} · {relationOne(r.activity)?.title??"Atividade"}</span>
            <small>{r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&e.published_at)?"Corrigida":"Aguardando"}</small>
          </button>)}
        </div>
        <div className="activity-created-list"><strong>Atividades criadas</strong>{(builderData?.activities??[]).map(a=><div className="activity-created-row" key={a.id}><span>{a.title}</span><small>{(a.activity_phase??"preparation").replaceAll("_"," ")} · {(a.activity_type??"practice").replaceAll("_"," ")}</small></div>)}</div>
      </section>
    </div>
    {selected?<section className="feature-panel evaluation-panel">
      <div className="panel-heading"><div><span className="section-heading__eyebrow">CORREÇÃO INDIVIDUAL</span><h2>{studentName(selected)}</h2></div><button type="button" className="icon-button" onClick={()=>setSelected(null)} aria-label="Fechar"><i className="fa-solid fa-xmark"/></button></div>
      <p><strong>{selectedActivity?.title??"Atividade"}</strong> · Tentativa {selected.attempt_number}</p><p>{selectedActivity?.instructions}</p>
      <div className="activity-answer-review">{(selectedActivity?.activity_items??[]).map((item,index)=>{const answer=answersFrom(selected.response_text)[item.id];return <article className="student-answer" key={item.id}><span>ITEM {index+1} · {item.item_type.toUpperCase()}</span><strong>{item.prompt}</strong>{item.context?<small>{item.context}</small>:null}<p><b>Resposta do aluno:</b> {answer??"Não respondido"}</p><p><b>Gabarito:</b> {relationOne(item.answer_key)?.expected_answer??"Não cadastrado"}</p>{relationOne(item.answer_key)?.notes?<small>Critério: {relationOne(item.answer_key)?.notes}</small>:null}</article>})}</div>
      {selectedEvaluation?<div className="student-feedback"><strong>Feedback já enviado ao aluno</strong><span className="status-pill status-pill--active">{selectedEvaluation.result==="correct"?"Correto":selectedEvaluation.result==="almost"?"Quase lá":"Precisa revisar"}</span><p>{selectedEvaluation.feedback}</p><small>Publicado em {new Date(selectedEvaluation.published_at??selectedEvaluation.created_at).toLocaleString("pt-BR")}</small></div>:<><Button type="button" variant="secondary" isLoading={aiLoading} loadingLabel="Analisando..." onClick={suggestWithAI}>Sugerir correção com IA</Button>
      <form className="evaluation-form" onSubmit={publish}><label htmlFor="evaluation-result">Resultado</label><select id="evaluation-result" value={result} onChange={e=>setResult(e.target.value)}><option value="correct">Correto</option><option value="almost">Quase lá</option><option value="review">Precisa revisar</option></select><label htmlFor="evaluation-feedback">Feedback para o aluno</label><textarea id="evaluation-feedback" rows={6} value={feedback} onChange={e=>setFeedback(e.target.value)} required maxLength={6000}/><Button type="submit" isLoading={saving} loadingLabel="Enviando..." disabled={!feedback.trim()}>Enviar correção ao aluno</Button></form></>}
    </section>:null}
  </section>;
}
