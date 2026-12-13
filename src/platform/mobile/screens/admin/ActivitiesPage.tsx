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
type Item = { id:string; activity_id:string; prompt:string; context:string|null; position:number; answer_key:Related<{expected_answer:string;notes:string|null}> };
type ActivityDetail = {title:string;instructions:string;activity_items:Item[]};
type ResponseRow = {
  id:string; activity_id:string; enrollment_id:string; response_text:string; attempt_number:number; submitted_at:string;
  activity:Related<ActivityDetail>;
  enrollment:Related<{student_id:string}>;
  evaluation_attempts:{id:string;evaluator:string;published_at:string|null;result:string;feedback:string;created_at:string}[]|null;
};
type DraftItem = { prompt:string; expected_answer:string };
type CourseRow = {id:string;name:string;language_code:string};
type ModuleRow = {id:string;title:string;position:number;course_id:string};
type ClassModuleRow = {class_id:string;module_id:string;position:number};
type ActivityRow = {id:string;title:string;module_id:string;active:boolean};
type BatchRow = {id:string;class_id:string;module_id:string;batch_number:number;status:"draft"|"released";released_at:string|null};
type BatchItemRow = {batch_id:string;activity_id:string;position:number};
type Data = {
  classes:{id:string;name:string}[];
  courses:CourseRow[];
  modules:ModuleRow[];
  classModules:ClassModuleRow[];
  activities:ActivityRow[];
  batches:BatchRow[];
  batchItems:BatchItemRow[];
  responses:ResponseRow[];
  students:{id:string;full_name:string}[];
};
function moduleNumber(position:number){return String(position).padStart(2,"0")}
function moduleTopic(title:string){return /^m[oó]dulo\s+\d+$/i.test(title.trim())?"":title.trim()}
function answersFrom(text:string):Record<string,string>{
  try{const value=JSON.parse(text) as unknown;if(value&&typeof value==="object"&&!Array.isArray(value))return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,String(v??"")]))}catch{/* legacy raw answer */}
  return {answer:text};
}
function relationOne<T>(value:Related<T>|undefined):T|undefined{
  if(Array.isArray(value))return value[0] as T|undefined;
  return value as T|undefined;
}

export function ActivitiesPage(){
  // Activities belong to modules; each class receives them through its own release batches.
  const {data:builderData,isLoading:builderLoading,error:builderError,refetch:refetchBuilder}=useCachedQuery<Pick<Data,"classes"|"courses"|"modules"|"classModules"|"activities"|"batches"|"batchItems">>("admin:activities:builder",async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const [classes,courses,modules,activities,batches,classModules,batchItems]=await Promise.all([
      supabase.from("classes").select("id,name").eq("status","active").order("name"),
      supabase.from("courses").select("id,name,language_code").order("name"),
      supabase.from("modules").select("id,title,position,course_id").is("archived_at",null).order("course_id").order("position"),
      supabase.from("activities").select("id,title,module_id,active").order("position"),
      supabase.from("activity_release_batches").select("id,class_id,module_id,batch_number,status,released_at").order("batch_number"),
      supabase.from("class_modules").select("class_id,module_id,position").order("position"),
      supabase.from("activity_release_batch_items").select("batch_id,activity_id,position").order("position"),
    ]);
    for(const query of [classes,courses,modules,activities,batches,classModules,batchItems])if(query.error)throw query.error;
    return {
      classes:(classes.data??[]) as Data["classes"],
      courses:(courses.data??[]) as CourseRow[],
      modules:(modules.data??[]) as Data["modules"],
      activities:(activities.data??[]) as Data["activities"],
      batches:(batches.data??[]) as Data["batches"],
      classModules:(classModules.data??[]) as Data["classModules"],
      batchItems:(batchItems.data??[]) as Data["batchItems"],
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
    if(!base.length)return {classes:[],courses:[],modules:[],classModules:[],activities:[],batches:[],batchItems:[],responses:[],students:[]};
    const responseIds=[...new Set(base.map(r=>r.id))];
    const activityIds=[...new Set(base.map(r=>r.activity_id))];
    const enrollmentIds=[...new Set(base.map(r=>r.enrollment_id))];
    const [activitiesQ,enrollmentsQ,evaluationsQ,itemsQ]=await Promise.all([
      supabase.from("activities").select("id,title,instructions").in("id",activityIds),
      supabase.from("enrollments").select("id,student_id").in("id",enrollmentIds),
      supabase.from("evaluation_attempts").select("id,response_id,evaluator,published_at,result,feedback,created_at").in("response_id",responseIds).order("created_at",{ascending:false}),
      supabase.from("activity_items").select("id,activity_id,prompt,context,position").in("activity_id",activityIds).order("position"),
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
    return {classes:[],courses:[],modules:[],classModules:[],activities:[],batches:[],batchItems:[],responses,students:(profiles.data??[]) as Data["students"]};
  },30000);
  const [title,setTitle]=useState(""); const [instructions,setInstructions]=useState(""); const [moduleId,setModuleId]=useState(""); const [dueAt,setDueAt]=useState("");
  const [items,setItems]=useState<DraftItem[]>([{prompt:"",expected_answer:""}]);
  const [moduleTitle,setModuleTitle]=useState(""); const [moduleCourseId,setModuleCourseId]=useState(""); const [creatingModule,setCreatingModule]=useState(false);
  const [createCourseOpen,setCreateCourseOpen]=useState(false); const [courseName,setCourseName]=useState(""); const [courseLanguage,setCourseLanguage]=useState("en"); const [creatingCourse,setCreatingCourse]=useState(false);
  const [creating,setCreating]=useState(false); const [creatingBatchKey,setCreatingBatchKey]=useState<string|null>(null); const [releasingBatchId,setReleasingBatchId]=useState<string|null>(null); const [batchSelection,setBatchSelection]=useState<Record<string,string[]>>({}); const [selected,setSelected]=useState<ResponseRow|null>(null); const [result,setResult]=useState("review"); const [feedback,setFeedback]=useState(""); const [saving,setSaving]=useState(false); const [aiLoading,setAiLoading]=useState(false);
  const { notify } = useFeedback();
  const students=useMemo(()=>new Map((data?.students??[]).map(s=>[s.id,s.full_name])),[data?.students]);
  const pending=(data?.responses??[]).filter(r=>!r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const reviewed=(data?.responses??[]).filter(r=>r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const [queueTab,setQueueTab]=useState<"pending"|"reviewed"|"all">("pending");
  const queueRows=queueTab==="pending"?pending:queueTab==="reviewed"?reviewed:(data?.responses??[]);
  const studentName=(r:ResponseRow)=>students.get(relationOne(r.enrollment)?.student_id??"")??"Aluno";
  const selectedActivity=selected?relationOne(selected.activity):undefined;
  const selectedEvaluation=selected?.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at))??null;
  const selectedModuleCourseId=moduleCourseId||builderData?.courses[0]?.id||"";
  const selectedModuleCourse=builderData?.courses.find(course=>course.id===selectedModuleCourseId);
  const selectedCourseModules=(builderData?.modules??[])
    .filter(module=>module.course_id===selectedModuleCourseId)
    .sort((a,b)=>a.position-b.position);
  const nextModulePosition=Math.max(0,...selectedCourseModules.map(module=>module.position))+1;
  function updateItem(index:number,patch:Partial<DraftItem>){setItems(current=>current.map((item,i)=>i===index?{...item,...patch}:item))}
  async function createCourse(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||creatingCourse||!courseName.trim())return;
    const normalized=courseName.trim().toLocaleLowerCase("pt-BR");
    if((builderData?.courses??[]).some(course=>course.name.trim().toLocaleLowerCase("pt-BR")===normalized)){
      notify("Já existe um curso com esse nome.","warning");return;
    }
    setCreatingCourse(true);
    try{
      const {data:createdCourse,error:courseError}=await supabase.from("courses")
        .insert({name:courseName.trim(),language_code:courseLanguage})
        .select("id,name,language_code").single();
      if(courseError)throw courseError;
      setModuleCourseId(createdCourse.id);
      setCourseName("");setCourseLanguage("en");setCreateCourseOpen(false);
      invalidateCachedQueries("admin:activities:builder");
      await refetchBuilder();
      notify("Curso criado. Agora você pode cadastrar módulos nele.","success");
    }catch(cause){
      notify(describeSupabaseError("Criação do curso",cause),"error");
    }finally{setCreatingCourse(false)}
  }
  async function createModule(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||creatingModule)return;
    const selectedCourseId=selectedModuleCourseId;
    if(!selectedCourseId){notify("Crie ou selecione um curso antes de cadastrar o módulo.","warning");return;}
    setCreatingModule(true);
    try{
      const position=nextModulePosition;
      const generatedTitle=moduleTitle.trim()||"Módulo "+position;
      const {data:createdModule,error:moduleError}=await supabase.from("modules")
        .insert({course_id:selectedCourseId,title:generatedTitle,position})
        .select("id,title,position,course_id").single();
      if(moduleError)throw moduleError;
      setModuleId(createdModule.id);
      setModuleTitle("");
      invalidateCachedQueries("admin:activities:builder");
      await refetchBuilder();
      notify("Módulo criado. Ele já está selecionado no formulário de atividade.","success");
    }catch(cause){
      notify(describeSupabaseError("Criação do módulo",cause),"error");
    }finally{setCreatingModule(false)}
  }
  async function createActivity(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!moduleId)return;
    if(items.some(item=>!item.prompt.trim())){notify("Preencha o enunciado de todas as perguntas.","warning");return;}
    setCreating(true);
    try{
      const created=await supabase.rpc("create_module_activity_with_questions",{p_module_id:moduleId,p_title:title.trim(),p_instructions:instructions.trim(),p_due_at:dueAt?new Date(dueAt).toISOString():null,p_questions:items.map(item=>({prompt:item.prompt.trim(),expected_answer:item.expected_answer.trim()||null}))});
      if(created.error)throw created.error;
      setTitle("");setInstructions("");setDueAt("");setModuleId("");setItems([{prompt:"",expected_answer:""}]);
      invalidateCachedQueries("student:learning:");invalidateCachedQueries("home:dashboard:");invalidateCachedQueries("admin:activities:builder");
      await Promise.all([refetchBuilder(),refetch().catch(()=>undefined)]);
      notify("Atividade salva no módulo. Selecione uma turma e monte um lote para liberar até quatro atividades.","success");
    }catch(e){notify(describeSupabaseError("Criação da atividade",e),"error")}finally{setCreating(false)}
  }
  function toggleBatchActivity(selectionKey:string,activityId:string){
    setBatchSelection((current)=>{
      const selectedIds=current[selectionKey]??[];
      if(selectedIds.includes(activityId))return {...current,[selectionKey]:selectedIds.filter(id=>id!==activityId)};
      if(selectedIds.length>=4){notify("Cada lote pode conter no máximo quatro atividades.","warning");return current;}
      return {...current,[selectionKey]:[...selectedIds,activityId]};
    });
  }
  async function createModuleBatch(classId:string,moduleId:string,selectionKey:string){
    if(!supabase||creatingBatchKey)return;
    const activityIds=batchSelection[selectionKey]??[];
    if(!activityIds.length||activityIds.length>4)return;
    setCreatingBatchKey(selectionKey);
    try{
      const {error:batchError}=await supabase.rpc("create_module_activity_batch",{
        p_class_id:classId,p_module_id:moduleId,p_activity_ids:activityIds,
      });
      if(batchError)throw batchError;
      setBatchSelection(current=>({...current,[selectionKey]:[]}));
      invalidateCachedQueries("admin:activities:builder");
      await refetchBuilder();
      notify("Lote criado como rascunho. Revise e libere quando estiver pronto.","success");
    }catch(cause){
      notify(describeSupabaseError("Montagem do lote",cause),"error");
    }finally{
      setCreatingBatchKey(null);
    }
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
      <details className="activity-accordion activity-module-manager" open>
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">ORGANIZAÇÃO DO CONTEÚDO</span>
            <strong>Cursos e módulos</strong>
            <small>Crie a estrutura onde suas atividades serão organizadas.</small>
          </span>
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <div className="activity-accordion__body activity-module-manager__body">
          <section className="activity-module-create-card">
            <div className="activity-module-create-card__heading">
              <div>
                <span className="section-heading__eyebrow">SEQUÊNCIA DO CURSO</span>
                <strong>Adicionar módulo</strong>
                <small>O número é gerado automaticamente dentro do curso selecionado.</small>
              </div>
              <span className="activity-module-next-number" aria-label={"Próximo módulo " + moduleNumber(nextModulePosition)}>
                {moduleNumber(nextModulePosition)}
              </span>
            </div>
            <form className="activity-module-create" onSubmit={createModule}>
              <div className="activity-module-course-row">
                <FormField label="Curso" htmlFor="module-course">
                  <select id="module-course" value={selectedModuleCourseId} onChange={event=>{setModuleCourseId(event.target.value);setModuleId("");setModuleTitle("");}} required>
                    <option value="">Selecione um curso</option>
                    {(builderData?.courses??[]).map(course=><option key={course.id} value={course.id}>{course.name}</option>)}
                  </select>
                </FormField>
                <Button type="button" variant="secondary" className="activity-module-create__course-button" onClick={()=>setCreateCourseOpen(true)} aria-label="Criar novo curso" title="Criar novo curso">
                  <i className="fa-solid fa-plus" aria-hidden="true"/>
                </Button>
              </div>
              <FormField label="Tema do módulo" htmlFor="module-title" optional hint="Opcional. Sem um tema, o Buddy Class mantém apenas a numeração.">
                <input id="module-title" value={moduleTitle} onChange={event=>setModuleTitle(event.target.value)} maxLength={120} placeholder="Ex.: Apresentações pessoais"/>
              </FormField>
              <div className="activity-module-create-card__footer">
                <p>Será criado o módulo <strong>{moduleNumber(nextModulePosition)}</strong>{selectedModuleCourse?.name ? " de "+selectedModuleCourse.name : ""}.</p>
                <Button type="submit" isLoading={creatingModule} loadingLabel="Criando módulo..." disabled={!builderData?.courses.length||!selectedModuleCourseId}>
                  <i className="fa-solid fa-layer-group" aria-hidden="true"/> Adicionar módulo
                </Button>
              </div>
            </form>
          </section>
          {!builderLoading&&!(builderData?.courses.length) ? (
            <EmptyState icon="fa-book-open" title="Comece criando um curso" description="Crie o curso uma única vez. Depois, adicione quantos módulos precisar dentro dele."/>
          ) : null}
          <div className="activity-module-catalog">
            <div className="activity-module-catalog__heading">
              <div><strong>Módulos do curso</strong><small>{selectedModuleCourse?.name??"Selecione um curso"}</small></div>
              <span className="page-count">{selectedCourseModules.length}</span>
            </div>
            {builderLoading?<ListSkeleton rows={2}/>:
              selectedCourseModules.length ? (
                <div className="activity-module-catalog__list">
                  {selectedCourseModules.map(module=>{
                    const count=builderData?.activities.filter(activity=>activity.module_id===module.id).length??0;
                    const topic=moduleTopic(module.title);
                    return <button type="button" className={moduleId===module.id?"activity-module-catalog__item is-selected":"activity-module-catalog__item"} key={module.id} onClick={()=>{setModuleId(module.id);setModuleCourseId(module.course_id);}}>
                      <span className="activity-module-catalog__number">{moduleNumber(module.position)}</span>
                      <span className="activity-module-catalog__copy"><strong>{topic||"Módulo"}</strong><small>{count} atividade(s) cadastrada(s)</small></span>
                      <i className="fa-solid fa-chevron-right activity-module-catalog__arrow" aria-hidden="true"/>
                    </button>;
                  })}
                </div>
              ) : (
                <p className="form-hint">Nenhum módulo cadastrado neste curso. Adicione o primeiro acima.</p>
              )
            }
          </div>
        </div>
      </details>
      <details className="activity-accordion">
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">CRIAR CONTEÚDO</span>
            <strong>Nova atividade</strong>
            <small>Cadastre perguntas e respostas de referência.</small>
          </span>
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <form className="activity-accordion__body activity-builder" onSubmit={createActivity}>
        <FormField label="Título da atividade" htmlFor="activity-title">
          <input id="activity-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} required placeholder="Ex.: Talking about your weekend"/>
        </FormField>
        <FormField label="Orientação geral" htmlFor="activity-instructions" optional>
          <textarea id="activity-instructions" rows={3} value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={3000} placeholder="Ex.: Answer each question using complete sentences in English."/>
        </FormField>
        <FormField label="Módulo" htmlFor="activity-module">
          <select id="activity-module" value={moduleId} onChange={e=>setModuleId(e.target.value)} required>
            <option value="">Selecione o módulo</option>
            {(builderData?.modules??[]).map(module=>{
              const course=builderData?.courses.find(item=>item.id===module.course_id);
              const topic=moduleTopic(module.title);
              return <option key={module.id} value={module.id}>{course?.name??"Curso"} · {moduleNumber(module.position)}{topic?" — "+topic:""}</option>;
            })}
          </select>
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
        <p className="form-hint">A atividade pertence ao módulo, não a uma turma. Depois, vincule o módulo às turmas e libere o conteúdo em lotes de até quatro atividades.</p>
        <Button type="submit" isLoading={creating} loadingLabel="Salvando..." disabled={!builderData?.modules.length||!moduleId||!title.trim()||items.some(item=>!item.prompt.trim())}>Salvar atividade</Button>
        {!builderLoading&&!builderData?.modules.length?<p className="form-hint">Cadastre um módulo antes de criar atividades.</p>:null}
        </form>
      </details>
      <details className="activity-accordion">
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">ACOMPANHAMENTO</span>
            <strong>Respostas dos alunos</strong>
            <small>Consulte, corrija e acompanhe as devolutivas.</small>
          </span>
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
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <section className="activity-accordion__body activity-accordion__body--release activity-release-board">
          {builderLoading ? <ListSkeleton rows={3}/> :
            builderError ? <p className="inline-error" role="alert">{describeSupabaseError("Lotes de atividades",builderError)}</p> :
            !builderData?.classModules.length ? (
              <EmptyState icon="fa-layer-group" title="Nenhum módulo vinculado às turmas" description="Abra uma turma na área Turmas e vincule os módulos que ela deve receber."/>
            ) : (
              <div className="activity-release-board__classes">
                {builderData.classModules.map((mapping) => {
                  const classRow=builderData.classes.find((item)=>item.id===mapping.class_id);
                  const moduleRow=builderData.modules.find((item)=>item.id===mapping.module_id);
                  if(!classRow||!moduleRow)return null;
                  const selectionKey=classRow.id+":"+moduleRow.id;
                  const pairBatches=builderData.batches
                    .filter((batch)=>batch.class_id===classRow.id&&batch.module_id===moduleRow.id)
                    .sort((a,b)=>a.batch_number-b.batch_number);
                  const nextDraftId=pairBatches.find((batch)=>batch.status==="draft")?.id;
                  const pairBatchIds=new Set(pairBatches.map((batch)=>batch.id));
                  const assignedActivityIds=new Set(
                    builderData.batchItems.filter((item)=>pairBatchIds.has(item.batch_id)).map((item)=>item.activity_id)
                  );
                  const moduleActivities=builderData.activities.filter((activity)=>activity.module_id===moduleRow.id);
                  const availableActivities=moduleActivities.filter((activity)=>!assignedActivityIds.has(activity.id));
                  const selectedIds=batchSelection[selectionKey]??[];
                  return (
                    <section className="activity-class-group activity-module-group" key={selectionKey}>
                      <div className="activity-class-group__heading">
                        <div><strong>{moduleTopic(moduleRow.title)||"Módulo "+moduleNumber(moduleRow.position)}</strong><small>{classRow.name} · {builderData.courses.find(course=>course.id===moduleRow.course_id)?.name??"Curso"} · módulo {moduleNumber(moduleRow.position)}</small></div>
                        <span className="status-pill status-pill--active">{moduleActivities.length} atividade(s)</span>
                      </div>
                      {pairBatches.length ? (
                        <div className="activity-batch-list">
                          {pairBatches.map((batch)=>{
                            const batchActivities=builderData.batchItems
                              .filter((item)=>item.batch_id===batch.id)
                              .sort((a,b)=>a.position-b.position)
                              .map((item)=>builderData.activities.find((activity)=>activity.id===item.activity_id))
                              .filter((activity):activity is ActivityRow=>Boolean(activity));
                            const isNextDraft=batch.status==="draft"&&batch.id===nextDraftId;
                            return (
                              <article className="activity-batch-card" key={batch.id}>
                                <div className="activity-batch-card__header">
                                  <div><strong>Lote {batch.batch_number}</strong><small>{batchActivities.length} de 4 atividades</small></div>
                                  <span className={batch.status==="released"?"activity-batch-status is-released":"activity-batch-status is-draft"}>
                                    {batch.status==="released"?"Liberado":"Rascunho"}
                                  </span>
                                </div>
                                <div className="activity-batch-items">
                                  {batchActivities.map((activity)=><div className="activity-batch-item" key={activity.id}>
                                    <span>{activity.title}</span><small>{activity.active?"Disponível":"Aguardando lote"}</small>
                                  </div>)}
                                </div>
                                {batch.status==="draft" ? (
                                  <button type="button" className="activity-batch-release" onClick={()=>void releaseBatch(batch.id)} disabled={!isNextDraft||!batchActivities.length||releasingBatchId!==null}>
                                    {releasingBatchId===batch.id?"Liberando...":isNextDraft?"Liberar lote para a turma":"Libere o lote anterior primeiro"}
                                  </button>
                                ) : <small className="activity-batch-released-at">Disponível aos alunos{batch.released_at?" desde "+new Date(batch.released_at).toLocaleDateString("pt-BR"):""}.</small>}
                              </article>
                            );
                          })}
                        </div>
                      ) : <p className="activity-batch-empty">Nenhum lote montado para esta turma.</p>}
                      {availableActivities.length ? (
                        <div className="activity-module-picklist">
                          <div className="activity-module-picklist__heading">
                            <strong>Atividades disponíveis no módulo</strong>
                            <small>Selecione até quatro para montar o próximo lote.</small>
                          </div>
                          {availableActivities.map((activity)=><label className="activity-module-pick" key={activity.id}>
                            <input type="checkbox" checked={selectedIds.includes(activity.id)} disabled={!selectedIds.includes(activity.id)&&selectedIds.length>=4}
                              onChange={()=>toggleBatchActivity(selectionKey,activity.id)}/>
                            <span><strong>{activity.title}</strong><small>{activity.active?"Disponível em outra turma":"Aguardando liberação"}</small></span>
                          </label>)}
                          <button type="button" className="activity-batch-release"
                            onClick={()=>void createModuleBatch(classRow.id,moduleRow.id,selectionKey)}
                            disabled={!selectedIds.length||creatingBatchKey!==null}>
                            {creatingBatchKey===selectionKey?"Montando lote...":"Montar lote ("+selectedIds.length+"/4)"}
                          </button>
                        </div>
                      ) : <p className="activity-batch-empty">Todas as atividades deste módulo já foram incluídas em lotes para esta turma.</p>}
                    </section>
                  );
                })}

              </div>
            )}
        </section>
      </details>
    </div>
    {createCourseOpen?<Modal
      title="Novo curso"
      description="Crie um curso para organizar os módulos e as atividades."
      eyebrow="BIBLIOTECA"
      icon="fa-book-open"
      className="activity-course-modal"
      onClose={()=>{if(!creatingCourse)setCreateCourseOpen(false)}}
      closeOnBackdrop={!creatingCourse}
      footer={<>
        <Button type="button" variant="secondary" disabled={creatingCourse} onClick={()=>setCreateCourseOpen(false)}>Cancelar</Button>
        <Button type="submit" form="activity-create-course-form" isLoading={creatingCourse} loadingLabel="Criando...">Criar curso</Button>
      </>}
    >
      <form id="activity-create-course-form" className="activity-course-form" onSubmit={createCourse}>
        <FormField label="Nome do curso" htmlFor="course-name">
          <input id="course-name" value={courseName} onChange={event=>setCourseName(event.target.value)} maxLength={120} required placeholder="Ex.: Inglês geral"/>
        </FormField>
        <FormField label="Idioma" htmlFor="course-language">
          <select id="course-language" value={courseLanguage} onChange={event=>setCourseLanguage(event.target.value)}>
            <option value="en">Inglês</option>
            <option value="es">Espanhol</option>
            <option value="pt">Português</option>
          </select>
        </FormField>
      </form>
    </Modal>:null}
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
