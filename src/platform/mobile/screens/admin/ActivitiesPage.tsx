import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { Modal } from "../../../../components/ui/Modal";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";

type Related<T> = T | T[] | null;
type Item = { id:string; activity_id:string; item_type:string; prompt:string; context:string|null; position:number; answer_key:Related<{expected_answer:string;notes:string|null}> };
type ActivityDetail = {title:string;instructions:string;activity_phase:string;activity_items:Item[]};
type ResponseRow = {
  id:string; activity_id:string; enrollment_id:string; response_text:string; attempt_number:number; submitted_at:string;
  activity:Related<ActivityDetail>;
  enrollment:Related<{student_id:string}>;
  evaluation_attempts:{id:string;evaluator:string;published_at:string|null;result:string;feedback:string;created_at:string}[]|null;
};
type DraftItem = { prompt:string; expected_answer:string };
type Data = {
  classes:{id:string;name:string}[];
  activities:{id:string;title:string;class_id:string|null;active:boolean;release_batch_id:string|null}[];
  batches:{id:string;class_id:string;batch_number:number;status:"draft"|"released";released_at:string|null}[];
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
  const {data:builderData,isLoading:builderLoading,error:builderError,refetch:refetchBuilder}=useCachedQuery<Pick<Data,"classes"|"activities"|"batches">>("admin:activities:builder",async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const [classes,activities,batches]=await Promise.all([
      supabase.from("classes").select("id,name").eq("status","active").order("name"),
      supabase.from("activities").select("id,title,class_id,active,release_batch_id").not("class_id","is",null).order("position"),
      supabase.from("activity_release_batches").select("id,class_id,batch_number,status,released_at").order("batch_number"),
    ]);
    for(const query of [classes,activities,batches])if(query.error)throw query.error;
    return {
      classes:(classes.data??[]) as Data["classes"],
      activities:(activities.data??[]) as Data["activities"],
      batches:(batches.data??[]) as Data["batches"],
    };
  },30000);

  // Fetch response history in flat, bounded queries instead of one deep PostgREST join.
  const {data,isLoading,error,refetch}=useCachedQuery<Data>("admin:activities:responses",async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const responseQuery=await supabase.from("student_responses")
      .select("id,activity_id,enrollment_id,response_text,attempt_number,submitted_at")
      .order("submitted_at",{ascending:false}).limit(150);
    if(responseQuery.error)throw responseQuery.error;
    const base=responseQuery.data??[];
    if(!base.length)return {classes:[],activities:[],batches:[],responses:[],students:[]};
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
    return {classes:[],activities:[],batches:[],responses,students:(profiles.data??[]) as Data["students"]};
  },30000);
  const [title,setTitle]=useState(""); const [instructions,setInstructions]=useState(""); const [classId,setClassId]=useState(""); const [dueAt,setDueAt]=useState("");
  const [items,setItems]=useState<DraftItem[]>([{prompt:"",expected_answer:""}]);
  const [creating,setCreating]=useState(false); const [releasingBatchId,setReleasingBatchId]=useState<string|null>(null); const [selected,setSelected]=useState<ResponseRow|null>(null); const [result,setResult]=useState("review"); const [feedback,setFeedback]=useState(""); const [saving,setSaving]=useState(false); const [aiLoading,setAiLoading]=useState(false);
  const { notify } = useFeedback();
  const students=useMemo(()=>new Map((data?.students??[]).map(s=>[s.id,s.full_name])),[data?.students]);
  const pending=(data?.responses??[]).filter(r=>!r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const reviewed=(data?.responses??[]).filter(r=>r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const [queueTab,setQueueTab]=useState<"pending"|"reviewed"|"all">("pending");
  const queueRows=queueTab==="pending"?pending:queueTab==="reviewed"?reviewed:(data?.responses??[]);
  const studentName=(r:ResponseRow)=>students.get(relationOne(r.enrollment)?.student_id??"")??"Aluno";
  const selectedActivity=selected?relationOne(selected.activity):undefined;
  const selectedEvaluation=selected?.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at))??null;
  function updateItem(index:number,patch:Partial<DraftItem>){setItems(current=>current.map((item,i)=>i===index?{...item,...patch}:item))}
  async function createActivity(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!classId)return;
    if(items.some(item=>!item.prompt.trim())){notify("Preencha o enunciado de todas as perguntas.","warning");return;}
    setCreating(true);
    try{
      const created=await supabase.rpc("create_class_activity_with_questions",{p_class_id:classId,p_title:title.trim(),p_instructions:instructions.trim(),p_due_at:dueAt?new Date(dueAt).toISOString():null,p_questions:items.map(item=>({prompt:item.prompt.trim(),expected_answer:item.expected_answer.trim()||null}))});
      if(created.error)throw created.error;
      setTitle("");setInstructions("");setDueAt("");setItems([{prompt:"",expected_answer:""}]);
      invalidateCachedQueries("student:learning:");invalidateCachedQueries("home:dashboard:");invalidateCachedQueries("admin:activities:builder");
      await Promise.all([refetchBuilder(),refetch().catch(()=>undefined)]);
      notify("Atividade salva em rascunho. Libere o lote quando estiver pronto.","success");
    }catch(e){notify(describeSupabaseError("Criação da atividade",e),"error")}finally{setCreating(false)}
  }
  async function releaseBatch(batchId:string){
    if(!supabase)return;
    setReleasingBatchId(batchId);
    try{
      const {data:released,error:releaseError}=await supabase.rpc("release_activity_batch",{p_batch_id:batchId});
      if(releaseError)throw releaseError;
      invalidateCachedQueries("student:learning:");
      invalidateCachedQueries("home:dashboard:");
      await refetchBuilder();
      const summary=released as {batch_number?:number;activity_count?:number}|null;
      notify("Lote "+(summary?.batch_number??"")+" liberado com "+(summary?.activity_count??0)+" atividade(s).","success");
    }catch(cause){
      notify(describeSupabaseError("Liberação do lote",cause),"error");
    }finally{
      setReleasingBatchId(null);
    }
  }
  async function suggestWithAI(){
    if(!supabase||!selected)return;setAiLoading(true);
    try{
      const {data:response,error:fnError}=await supabase.functions.invoke("suggest-evaluation",{body:{response_id:selected.id}});
      if(fnError)throw fnError;if(response?.error)throw new Error(response.message??response.error);
      const suggestion=response?.suggestion;if(!suggestion||!["correct","almost","review"].includes(suggestion.result)||typeof suggestion.feedback!=="string")throw new Error("Resposta inválida da IA.");
      const detail=Array.isArray(suggestion.item_feedback)?suggestion.item_feedback.map((i:{feedback?:string;suggested_answer?:string},n:number)=>`${n+1}. ${i.feedback??""}${i.suggested_answer?"\nSugestão: "+i.suggested_answer:""}`).join("\n\n"):"";
      setResult(suggestion.result);setFeedback(suggestion.feedback+(detail?"\n\nAnálise por item:\n"+detail:""));notify("Sugestão gerada. Revise antes de enviar.","info");
    }catch(e){notify(describeSupabaseError("Sugestão da IA",e),"error")}finally{setAiLoading(false)}
  }
  async function publish(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!selected||!feedback.trim())return;setSaving(true);
    try{
      const {data:auth,error:authError}=await supabase.auth.getUser();if(authError||!auth.user)throw new Error("Sessão expirada.");
      const {error:insertError}=await supabase.from("evaluation_attempts").insert({response_id:selected.id,result,feedback:feedback.trim(),evaluator:"teacher",created_by:auth.user.id,published_at:new Date().toISOString()});
      if(insertError)throw insertError;setSelected(null);setFeedback("");invalidateCachedQueries("home:dashboard:");await refetch();notify("Correção enviada. O aluno receberá uma notificação.","success");
    }catch(e){notify(describeSupabaseError("Envio da correção",e),"error")}finally{setSaving(false)}
  }
  return <section className="feature-page">
    <div className="overview-stat-grid overview-stat-grid--3 activity-overview" aria-label="Resumo das atividades">
      <article className="overview-stat overview-stat--violet">
        <span className="overview-stat__icon"><i className="fa-solid fa-file-pen"/></span>
        <span className="overview-stat__copy"><strong>{pending.length}</strong><small>Para corrigir</small></span>
        <span className="overview-stat__track"><i style={{width:(pending.length+reviewed.length)?(pending.length/(pending.length+reviewed.length)*100)+"%":"0%"}}/></span>
      </article>
      <article className="overview-stat overview-stat--green">
        <span className="overview-stat__icon"><i className="fa-solid fa-circle-check"/></span>
        <span className="overview-stat__copy"><strong>{reviewed.length}</strong><small>Corrigidas</small></span>
        <span className="overview-stat__track"><i style={{width:(pending.length+reviewed.length)?(reviewed.length/(pending.length+reviewed.length)*100)+"%":"0%"}}/></span>
      </article>
      <article className="overview-stat overview-stat--blue">
        <span className="overview-stat__icon"><i className="fa-solid fa-list-check"/></span>
        <span className="overview-stat__copy"><strong>{builderData?.activities.length??0}</strong><small>Cadastradas</small></span>
        <span className="overview-stat__track"><i style={{width:(builderData?.activities.length??0)>0?"100%":"0%"}}/></span>
      </article>
    </div>
    {builderError?<p className="inline-error" role="alert">{describeSupabaseError("Carregamento do formulário",builderError)}</p>:null}
    <div className="activity-accordion-list">
      <details className="activity-accordion">
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">CRIAR CONTEÚDO</span>
            <strong>Nova atividade</strong>
            <small>Cadastre perguntas e respostas de referência.</small>
          </span>
          <span className="page-count">{items.length} pergunta(s)</span>
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <form className="activity-accordion__body activity-builder" onSubmit={createActivity}>
        <FormField label="Título da atividade" htmlFor="activity-title">
          <input id="activity-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} required placeholder="Ex.: Talking about your weekend"/>
        </FormField>
        <FormField label="Orientação geral" htmlFor="activity-instructions" optional>
          <textarea id="activity-instructions" rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={3000} placeholder="Ex.: Answer each question using complete sentences in English."/>
        </FormField>
        <FormField label="Turma" htmlFor="activity-class">
          <select id="activity-class" value={classId} onChange={e=>setClassId(e.target.value)} required><option value="">Selecione a turma</option>{(builderData?.classes??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </FormField>
        <FormField label="Prazo" htmlFor="activity-due" optional>
          <input id="activity-due" type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)}/>
        </FormField>
        <div className="activity-items-heading"><strong>Perguntas</strong><button type="button" className="text-button" onClick={()=>setItems(v=>v.length<30?[...v,{prompt:"",expected_answer:""}]:v)} disabled={items.length>=30}><i className="fa-solid fa-plus"/> Adicionar pergunta</button></div>
        {items.map((item,index)=><article className="activity-item-editor" key={index}>
          <div className="activity-item-editor__top"><strong>Pergunta {index+1}</strong>{items.length>1?<button className="text-button text-button--danger" type="button" onClick={()=>setItems(v=>v.filter((_,i)=>i!==index))}>Remover</button>:null}</div>
          <FormField label="Pergunta em inglês" htmlFor={`item-prompt-${index}`}>
            <textarea id={`item-prompt-${index}`} rows={2} value={item.prompt} onChange={e=>updateItem(index,{prompt:e.target.value})} maxLength={2000} required placeholder="Ex.: What do you usually do after work?"/>
          </FormField>
          <FormField label="Resposta de referência" htmlFor={`item-answer-${index}`} optional hint="Visível apenas para o professor.">
            <textarea id={`item-answer-${index}`} rows={2} value={item.expected_answer} onChange={e=>updateItem(index,{expected_answer:e.target.value})} maxLength={4000} placeholder="Ex.: I usually go to the gym or cook dinner."/>
          </FormField>
        </article>)}
        <p className="form-hint">As atividades ficam em rascunho até a liberação do lote. Cada lote reúne até quatro atividades da mesma turma.</p>
        <Button type="submit" isLoading={creating} loadingLabel="Salvando..." disabled={!builderData?.classes.length||!classId||!title.trim()||items.some(item=>!item.prompt.trim())}>Salvar atividade</Button>
        {!builderLoading&&!builderData?.classes.length?<p className="form-hint">Cadastre uma turma antes de criar uma atividade.</p>:null}
        </form>
      </details>
      <details className="activity-accordion">
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">ACOMPANHAMENTO</span>
            <strong>Respostas dos alunos</strong>
            <small>Consulte, corrija e acompanhe as devolutivas.</small>
          </span>
          <span className="page-count">{queueRows.length}</span>
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <section className="activity-accordion__body activity-accordion__body--queue">
        <div className="activity-queue-tabs" role="group" aria-label="Filtrar respostas">
          <button type="button" className={queueTab==="pending"?"is-active":""} aria-pressed={queueTab==="pending"} onClick={()=>{setQueueTab("pending");setSelected(null)}}>Pendentes ({pending.length})</button>
          <button type="button" className={queueTab==="reviewed"?"is-active":""} aria-pressed={queueTab==="reviewed"} onClick={()=>{setQueueTab("reviewed");setSelected(null)}}>Enviadas ({reviewed.length})</button>
          <button type="button" className={queueTab==="all"?"is-active":""} aria-pressed={queueTab==="all"} onClick={()=>{setQueueTab("all");setSelected(null)}}>Todas ({data?.responses.length??0})</button>
        </div>
        {isLoading?<ListSkeleton rows={4}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Fila de correção",error)}</p>:queueRows.length===0?<EmptyState icon={queueTab==="pending"?"fa-check-circle":"fa-inbox"} title={queueTab==="pending"?"Nenhuma resposta pendente":queueTab==="reviewed"?"Nenhuma correção enviada":"Nenhuma resposta recebida"} description={queueTab==="pending"?"As respostas recebidas dos alunos aparecerão aqui.":queueTab==="reviewed"?"As devolutivas publicadas ficam disponíveis aqui para consulta durante e depois das aulas.":"As respostas dos alunos aparecerão aqui para consulta e correção."}/>:
        <div className="student-list">{queueRows.map(r=>{
          const published=r.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at));
          return <button type="button" className="student-row activity-response-row" key={r.id} onClick={()=>{setSelected(r);setFeedback(published?.feedback??"");setResult(published?.result??"review")}}>
            <span className="student-row__avatar"><i className={published?"fa-solid fa-check":"fa-solid fa-file-pen"}/></span><span className="student-row__copy"><strong>{studentName(r)}</strong><small>{relationOne(r.activity)?.title??"Atividade"} · Tentativa {r.attempt_number} · {new Date(r.submitted_at).toLocaleDateString("pt-BR")}</small></span><span className={published?"status-pill status-pill--active":"status-pill"}>{published?"Enviada":"Corrigir"}</span>
          </button>;
        })}</div>}
        </section>
      </details>
      <details className="activity-accordion">
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">PUBLICAÇÃO PARA AS TURMAS</span>
            <strong>Atividades cadastradas</strong>
            <small>Organize os lotes e libere o conteúdo para cada turma.</small>
          </span>
          <span className="page-count">{builderData?.activities.length??0}</span>
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <section className="activity-accordion__body activity-accordion__body--release activity-release-board">
      {builderLoading?<ListSkeleton rows={3}/>:builderError?<p className="inline-error" role="alert">{describeSupabaseError("Lotes de atividades",builderError)}</p>:
        <div className="activity-release-board__classes">
          {(builderData?.classes??[]).map(classRow=>{
            const classBatches=(builderData?.batches??[]).filter(batch=>batch.class_id===classRow.id);
            const nextDraftId=classBatches.find(batch=>batch.status==="draft")?.id;
            const classActivityCount=(builderData?.activities??[]).filter(activity=>activity.class_id===classRow.id).length;
            return <section className="activity-class-group" key={classRow.id}>
              <div className="activity-class-group__heading">
                <strong>{classRow.name}</strong>
                <small>{classActivityCount} atividade(s)</small>
              </div>
              {classBatches.length===0?<p className="activity-batch-empty">Nenhuma atividade cadastrada para esta turma.</p>:
                <div className="activity-batch-list">
                  {classBatches.map(batch=>{
                    const batchActivities=(builderData?.activities??[]).filter(activity=>activity.release_batch_id===batch.id);
                    const isNextDraft=batch.status==="draft"&&batch.id===nextDraftId;
                    return <article className="activity-batch-card" key={batch.id}>
                      <div className="activity-batch-card__header">
                        <div>
                          <strong>Lote {batch.batch_number}</strong>
                          <small>{batchActivities.length} de 4 atividades</small>
                        </div>
                        <span className={batch.status==="released"?"activity-batch-status is-released":"activity-batch-status is-draft"}>
                          {batch.status==="released"?"Liberado":"Rascunho"}
                        </span>
                      </div>
                      {batchActivities.length>0?
                        <div className="activity-batch-items">
                          {batchActivities.map(activity=><div className="activity-batch-item" key={activity.id}>
                            <span>{activity.title}</span>
                            <small>{activity.active?"Disponível":"Aguardando lote"}</small>
                          </div>)}
                        </div>
                        :<p className="activity-batch-empty">Nenhuma atividade neste lote.</p>}
                      {batch.status==="draft"?
                        <button type="button" className="activity-batch-release" onClick={()=>void releaseBatch(batch.id)} disabled={!isNextDraft||!batchActivities.length||releasingBatchId!==null}>
                          {releasingBatchId===batch.id?"Liberando...":isNextDraft?"Liberar lote para a turma":"Libere o lote anterior primeiro"}
                        </button>
                        :<small className="activity-batch-released-at">Disponível aos alunos{batch.released_at?" desde "+new Date(batch.released_at).toLocaleDateString("pt-BR"):""}.</small>}
                    </article>;
                  })}
                </div>}
            </section>;
          })}
        </div>}
        </section>
      </details>
    </div>
    {selected?<Modal
      title={studentName(selected)}
      description={(selectedActivity?.title??"Atividade")+" · Tentativa "+selected.attempt_number}
      eyebrow="CORREÇÃO INDIVIDUAL"
      icon="fa-clipboard-check"
      onClose={()=>setSelected(null)}
      className="evaluation-modal"
    >
      <p>{selectedActivity?.instructions}</p>
      <div className="activity-answer-review">{(selectedActivity?.activity_items??[]).map((item,index)=>{const answer=answersFrom(selected.response_text)[item.id];return <article className="student-answer" key={item.id}><span>PERGUNTA {index+1}</span><strong>{item.prompt}</strong>{item.context?<small>{item.context}</small>:null}<p><b>Resposta do aluno:</b> {answer??"Não respondido"}</p>{relationOne(item.answer_key)?.expected_answer?<p><b>Resposta de referência:</b> {relationOne(item.answer_key)?.expected_answer}</p>:null}{relationOne(item.answer_key)?.notes?<small>Critério: {relationOne(item.answer_key)?.notes}</small>:null}</article>})}</div>
      {selectedEvaluation?<div className="student-feedback"><strong>Feedback já enviado ao aluno</strong><span className="status-pill status-pill--active">{selectedEvaluation.result==="correct"?"Correto":selectedEvaluation.result==="almost"?"Quase lá":"Precisa revisar"}</span><p>{selectedEvaluation.feedback}</p><small>Publicado em {new Date(selectedEvaluation.published_at??selectedEvaluation.created_at).toLocaleString("pt-BR")}</small></div>:<>
        <Button type="button" variant="secondary" isLoading={aiLoading} loadingLabel="Analisando..." onClick={suggestWithAI}>Sugerir correção com IA</Button>
        <form className="evaluation-form" onSubmit={publish}>
          <FormField label="Resultado" htmlFor="evaluation-result">
            <select id="evaluation-result" value={result} onChange={e=>setResult(e.target.value)}><option value="correct">Correto</option><option value="almost">Quase lá</option><option value="review">Precisa revisar</option></select>
          </FormField>
          <FormField label="Feedback para o aluno" htmlFor="evaluation-feedback">
            <textarea id="evaluation-feedback" rows={6} value={feedback} onChange={e=>setFeedback(e.target.value)} required maxLength={6000}/>
          </FormField>
          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={()=>setSelected(null)}>Fechar</Button>
            <Button type="submit" isLoading={saving} loadingLabel="Enviando..." disabled={!feedback.trim()}>Enviar correção</Button>
          </div>
        </form>
      </>}
    </Modal>:null}
  </section>;
}
