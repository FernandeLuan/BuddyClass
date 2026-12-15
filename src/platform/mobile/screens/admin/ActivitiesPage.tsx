import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  archiveActivityCourse,
  archiveActivityModule,
  createActivityCourse,
  createActivityModule,
  createModuleActivity,
  getActivityBuilderData,
  getModuleActivityForEditing,
  getActivityResponsesData,
  publishTeacherEvaluation,
  publishModuleActivitiesToClass,
  releaseActivityBatch,
  restoreActivityCourse,
  restoreActivityModule,
  updateActivityCourse,
  updateActivityModule,
  updateModuleActivityWithQuestions,
} from "../../../../features/activities/data";
import type {
  ActivityBuilderData,
  ActivityResponseRow as ResponseRow,
  ActivityResponsesData,
  ActivityRow,
  CourseRow,
  ModuleRow,
  ModuleActivityEditorData,
  ActivityAnswerType,
  ActivityAnswerOptions,
  ActivityItemEvaluationFeedback,
} from "../../../../features/activities/data";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";
import { Modal } from "../../../../components/ui/Modal";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";
import { useFeedback } from "../../../../components/feedback/FeedbackProvider";
import { answerValuesMatch, formatAnswerValue, formatModuleNumber, relationOne, toggleEvaluationResult } from "../../../../features/shared/domain";
import { PageTitle } from "../../../../components/ui/PageTitle";

export type ActivitySection = "courses" | "create" | "responses" | "published";

const activitySectionMeta: Record<ActivitySection, { eyebrow: string; title: string; description: string }> = {
  courses: {
    eyebrow: "ORGANIZAÇÃO DO CONTEÚDO",
    title: "Cursos e módulos",
    description: "Crie a estrutura onde suas atividades serão organizadas.",
  },
  create: {
    eyebrow: "CRIAR CONTEÚDO",
    title: "Nova atividade",
    description: "Cadastre perguntas e respostas de referência.",
  },
  responses: {
    eyebrow: "ACOMPANHAMENTO",
    title: "Respostas dos alunos",
    description: "Consulte, corrija e acompanhe as devolutivas.",
  },
  published: {
    eyebrow: "PUBLICAÇÃO PARA AS TURMAS",
    title: "Atividades cadastradas",
    description: "Libere os próximos conteúdos para cada turma no momento certo.",
  },
};

type DraftItem = {
  prompt:string; context:string; answer_type:ActivityAnswerType; answer_options:ActivityAnswerOptions;
  expected_answer:string; notes?:string; alternate_answers?:string[];
};
function createEmptyDraftItem():DraftItem{
  return {prompt:"",context:"",answer_type:"written",answer_options:{},expected_answer:"",notes:"",alternate_answers:[]};
}
function parseLines(value:string):string[]{
  return value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
}
function parseMatchingAnswer(value:string):Record<string,string>{
  try{
    const parsed:unknown=JSON.parse(value);
    if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)){
      return Object.fromEntries(Object.entries(parsed).map(([key,answer])=>[key,String(answer??"")]));
    }
  }catch{/* No matching answer has been configured yet. */}
  return {};
}
function formatExpectedAnswer(value:string):string{
  const matching=parseMatchingAnswer(value);
  return Object.keys(matching).length?formatAnswerValue(matching):value;
}
function draftQuestionIsReady(item:DraftItem):boolean{
  if(item.answer_type==="multiple_choice"){
    const choices=item.answer_options.choices??[];
    return choices.length>=2&&choices.length<=10&&new Set(choices).size===choices.length&&choices.includes(item.expected_answer);
  }
  if(item.answer_type==="matching"){
    const left=item.answer_options.left_items??[];
    const right=item.answer_options.right_items??[];
    const mapping=parseMatchingAnswer(item.expected_answer);
    return left.length>0&&left.length<=12&&new Set(left).size===left.length
      &&right.length>=2&&right.length<=12&&new Set(right).size===right.length
      &&left.every(value=>right.includes(mapping[value]??""));
  }
  return true;
}
function moduleTopic(title:string){return /^m[oó]dulo\s+\d+$/i.test(title.trim())?"":title.trim()}
function classStatusLabel(status:string){return status==="active"?"Ativa":status==="paused"?"Pausada":status==="ended"?"Encerrada":"Planejada"}
function answersFrom(text:string):Record<string,unknown>{
  try{const value:unknown=JSON.parse(text);if(value&&typeof value==="object"&&!Array.isArray(value))return value as Record<string,unknown>}catch{/* legacy raw answer */}
  return {answer:text};
}

type QuestionEditorCardProps = {
  item:DraftItem; index:number; prefix:string; readOnly?:boolean; editorStyle?:boolean;
  onChange:(patch:Partial<DraftItem>)=>void; onRemove?:()=>void;
};
function QuestionEditorCard({item,index,prefix,readOnly=false,editorStyle=false,onChange,onRemove}:QuestionEditorCardProps){
  const choices=item.answer_options.choices??[];
  const leftItems=item.answer_options.left_items??[];
  const rightItems=item.answer_options.right_items??[];
  const matchingMap=parseMatchingAnswer(item.expected_answer);
  const field=(name:string)=>prefix+"-"+name+"-"+index;
  return <article className={editorStyle?"activity-editor-question":"activity-item-editor"}>
    <div className={editorStyle?"activity-editor-question__heading":"activity-item-editor__top"}>
      <strong>Questão {index+1}</strong>
      {onRemove?<Button type="button" variant="ghost" className="activity-item-view-button" onClick={onRemove}>Remover</Button>:null}
    </div>
    <FormField label="Enunciado" htmlFor={field("prompt")}>
      <textarea id={field("prompt")} rows={2} value={item.prompt} onChange={event=>onChange({prompt:event.target.value})} maxLength={2000} required disabled={readOnly} placeholder="Ex.: I drink a cup of coffee."/>
    </FormField>
    <FormField label="Orientação curta para o aluno" htmlFor={field("context")} optional hint="Aparece logo abaixo do enunciado, em texto menor e cinza.">
      <input id={field("context")} value={item.context} onChange={event=>onChange({context:event.target.value})} maxLength={500} disabled={readOnly} placeholder="Ex.: Translate into English."/>
    </FormField>
    <FormField label="Formato da resposta" htmlFor={field("type")}>
      <select id={field("type")} value={item.answer_type} disabled={readOnly} onChange={event=>{
        const answer_type=event.target.value as ActivityAnswerType;
        onChange({answer_type,answer_options:answer_type==="matching"?{left_items:[],right_items:[]}:answer_type==="multiple_choice"?{choices:[]}: {},expected_answer:""});
      }}>
        <option value="written">Resposta escrita</option>
        <option value="fill_blank">Completar lacuna</option>
        <option value="multiple_choice">Múltipla escolha</option>
        <option value="matching">Associar colunas</option>
      </select>
    </FormField>
    {item.answer_type==="multiple_choice"?<>
      <FormField label="Alternativas" htmlFor={field("choices")} hint="Digite uma alternativa por linha.">
        <textarea id={field("choices")} rows={3} value={choices.join("\n")} onChange={event=>onChange({answer_options:{...item.answer_options,choices:parseLines(event.target.value)}})} disabled={readOnly} placeholder={"Food\nDrink"}/>
      </FormField>
      <FormField label="Alternativa correta" htmlFor={field("answer")} optional hint="Fica visível somente para o professor.">
        <select id={field("answer")} value={item.expected_answer} onChange={event=>onChange({expected_answer:event.target.value})} disabled={readOnly}>
          <option value="">Selecione o gabarito</option>
          {choices.map(choice=><option key={choice} value={choice}>{choice}</option>)}
        </select>
      </FormField>
    </>:item.answer_type==="matching"?<>
      <FormField label="Coluna A — itens" htmlFor={field("left")} hint="Digite um item por linha.">
        <textarea id={field("left")} rows={4} value={leftItems.join("\n")} onChange={event=>{
          const nextLeft=parseLines(event.target.value);
          const nextMap=Object.fromEntries(nextLeft.map(value=>[value,matchingMap[value]??""]));
          onChange({answer_options:{...item.answer_options,left_items:nextLeft},expected_answer:JSON.stringify(nextMap)});
        }} disabled={readOnly} placeholder={"Coffee\nBread\nWater"}/>
      </FormField>
      <FormField label="Coluna B — opções" htmlFor={field("right")} hint="Digite as opções possíveis, uma por linha.">
        <textarea id={field("right")} rows={3} value={rightItems.join("\n")} onChange={event=>onChange({answer_options:{...item.answer_options,right_items:parseLines(event.target.value)}})} disabled={readOnly} placeholder={"Food\nDrink"}/>
      </FormField>
      {leftItems.map(left=><FormField key={left} label={"Gabarito — "+left} htmlFor={field("match-"+left)} optional>
        <select id={field("match-"+left)} value={matchingMap[left]??""} disabled={readOnly} onChange={event=>{
          const next={...matchingMap,[left]:event.target.value};
          onChange({expected_answer:JSON.stringify(next)});
        }}>
          <option value="">Selecione a correspondência</option>
          {rightItems.map(right=><option key={right} value={right}>{right}</option>)}
        </select>
      </FormField>)}
    </>:<>
      <FormField label="Resposta de referência" htmlFor={field("answer")} optional hint="Fica visível somente para o professor.">
        {item.answer_type==="fill_blank"
          ?<input id={field("answer")} value={item.expected_answer} onChange={event=>onChange({expected_answer:event.target.value})} maxLength={4000} disabled={readOnly} placeholder="Palavra ou expressão esperada."/>
          :<textarea id={field("answer")} rows={2} value={item.expected_answer} onChange={event=>onChange({expected_answer:event.target.value})} maxLength={4000} disabled={readOnly}/>}
      </FormField>
    </>}
    <FormField label="Observação para correção" htmlFor={field("notes")} optional>
      <textarea id={field("notes")} rows={2} value={item.notes??""} onChange={event=>onChange({notes:event.target.value})} maxLength={2000} disabled={readOnly}/>
    </FormField>
    {item.answer_type==="multiple_choice"&&!draftQuestionIsReady(item)?<small className="inline-error">Cadastre pelo menos duas alternativas e selecione a correta.</small>:null}
    {item.answer_type==="matching"&&!draftQuestionIsReady(item)?<small className="inline-error">Configure os itens das duas colunas e o gabarito de cada associação.</small>:null}
  </article>;
}

type ActivitiesPageProps = {
  section: ActivitySection;
  onBack: () => void;
  focusResponseId?: string | null;
};

export function ActivitiesPage({ section, onBack, focusResponseId = null }: ActivitiesPageProps){
  // Activities belong to modules; each class receives them through its own release batches.
  const {data:builderData,isLoading:builderLoading,error:builderError,refetch:refetchBuilder}=useCachedQuery<ActivityBuilderData>(
    "admin:activities:builder",getActivityBuilderData,30000,section !== "responses",
  );

  const {data,isLoading,error,refetch}=useCachedQuery<ActivityResponsesData>(
    "admin:activities:responses",getActivityResponsesData,30000,section === "responses",
  );
  const [title,setTitle]=useState(""); const [instructions,setInstructions]=useState(""); const [moduleId,setModuleId]=useState(""); const [dueAt,setDueAt]=useState("");
  const [items,setItems]=useState<DraftItem[]>([createEmptyDraftItem()]);
  const [moduleTitle,setModuleTitle]=useState(""); const [moduleCourseId,setModuleCourseId]=useState(""); const [creatingModule,setCreatingModule]=useState(false);
  const [createCourseOpen,setCreateCourseOpen]=useState(false); const [courseName,setCourseName]=useState(""); const [creatingCourse,setCreatingCourse]=useState(false);
  const [editingCourse,setEditingCourse]=useState<CourseRow|null>(null); const [courseEditName,setCourseEditName]=useState(""); const [savingCourseEdit,setSavingCourseEdit]=useState(false);
  const [editingModule,setEditingModule]=useState<ModuleRow|null>(null); const [moduleEditTitle,setModuleEditTitle]=useState(""); const [savingModuleEdit,setSavingModuleEdit]=useState(false);
  const [showArchived,setShowArchived]=useState(false); const [archivingId,setArchivingId]=useState<string|null>(null);
  const [creating,setCreating]=useState(false); const [creatingBatchKey,setCreatingBatchKey]=useState<string|null>(null); const [releasingBatchId,setReleasingBatchId]=useState<string|null>(null); const [batchSelection,setBatchSelection]=useState<Record<string,string[]>>({});
  const [selected,setSelected]=useState<ResponseRow|null>(null);
  const [feedback,setFeedback]=useState("");
  const [itemResults,setItemResults]=useState<Record<string,"correct"|"needs_revision">>({});
  const [itemComments,setItemComments]=useState<Record<string,string>>({});
  const [saving,setSaving]=useState(false);
  const [activityEditor,setActivityEditor]=useState<ModuleActivityEditorData|null>(null); const [activityEditorLoadingId,setActivityEditorLoadingId]=useState<string|null>(null); const [activityEditorReadOnly,setActivityEditorReadOnly]=useState(false); const [activityEditorSaving,setActivityEditorSaving]=useState(false);
  const [activityEditTitle,setActivityEditTitle]=useState(""); const [activityEditInstructions,setActivityEditInstructions]=useState(""); const [activityEditDueAt,setActivityEditDueAt]=useState(""); const [activityEditItems,setActivityEditItems]=useState<DraftItem[]>([]);
  const { notify, confirm } = useFeedback();
  const students=useMemo(()=>new Map((data?.students??[]).map(s=>[s.id,s.full_name])),[data?.students]);
  const pending=(data?.responses??[]).filter(r=>!r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const reviewed=(data?.responses??[]).filter(r=>r.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at)));
  const [queueTab,setQueueTab]=useState<"pending"|"reviewed"|"all">("pending");
  const queueRows=queueTab==="pending"?pending:queueTab==="reviewed"?reviewed:(data?.responses??[]);
  const studentName=(r:ResponseRow)=>students.get(relationOne(r.enrollment)?.student_id??"")??"Aluno";
  const selectedActivity=selected?relationOne(selected.activity):undefined;
  const selectedEvaluation=selected?.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at))??null;
  const currentResponseAnswers=selected?answersFrom(selected.response_text):{};
  const previousResponse=selected&&selected.attempt_number>1
    ? (data?.responses??[]).find(response=>
        response.activity_id===selected.activity_id
        && response.enrollment_id===selected.enrollment_id
        && response.attempt_number===selected.attempt_number-1)
    : undefined;
  const previousEvaluation=previousResponse?.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at))??null;
  const previousResponseAnswers=previousResponse?answersFrom(previousResponse.response_text):{};
  const previousItemFeedbackById=new Map((previousEvaluation?.item_feedback??[]).map(item=>[item.activity_item_id,item]));
  const selectedItemFeedbackById=new Map((selectedEvaluation?.item_feedback??[]).map(item=>[item.activity_item_id,item]));
  const focusResponseHandledRef=useRef<string|null>(null);

  function selectResponse(response:ResponseRow){
    const published=response.evaluation_attempts?.find(e=>e.evaluator==="teacher"&&Boolean(e.published_at))??null;
    setSelected(response);
    setFeedback(published?.feedback??"");
    setItemResults(Object.fromEntries((published?.item_feedback??[]).map(item=>[item.activity_item_id,item.result])));
    setItemComments(Object.fromEntries((published?.item_feedback??[]).map(item=>[item.activity_item_id,item.feedback??""])));
  }

  useEffect(()=>{
    if(!focusResponseId){
      focusResponseHandledRef.current=null;
      return;
    }
    if(section!=="responses"||isLoading||!data?.responses.length||focusResponseHandledRef.current===focusResponseId)return;
    const target=data.responses.find(response=>response.id===focusResponseId);
    focusResponseHandledRef.current=focusResponseId;
    if(target){
      setQueueTab(target.evaluation_attempts?.some(e=>e.evaluator==="teacher"&&Boolean(e.published_at))?"reviewed":"pending");
      selectResponse(target);
    }else{
      notify("A resposta vinculada a esta notificação não está mais na fila recente.","warning");
    }
  },[focusResponseId,section,isLoading,data?.responses]);
  const activeCourses=(builderData?.courses??[]).filter(course=>!course.archived_at);
  const archivedCourses=(builderData?.courses??[]).filter(course=>Boolean(course.archived_at));
  const archivedCourseIds=new Set(archivedCourses.map(course=>course.id));
  const activeModules=(builderData?.modules??[]).filter(module=>!module.archived_at&&!archivedCourseIds.has(module.course_id));
  const archivedModules=(builderData?.modules??[]).filter(module=>Boolean(module.archived_at)&&!archivedCourseIds.has(module.course_id));
  const selectedModuleCourseId=moduleCourseId||activeCourses[0]?.id||"";
  const selectedModuleCourse=activeCourses.find(course=>course.id===selectedModuleCourseId);
  const selectedCourseModules=activeModules
    .filter(module=>module.course_id===selectedModuleCourseId)
    .sort((a,b)=>a.position-b.position);
  // Archived module positions remain reserved by the database unique constraint.
  const nextModulePosition=Math.max(0,...(builderData?.modules??[]).filter(module=>module.course_id===selectedModuleCourseId).map(module=>module.position))+1;
  const publicationTargets=(builderData?.classModules??[]).flatMap(mapping=>{
    const classRow=builderData?.classes.find(item=>item.id===mapping.class_id);
    const moduleRow=builderData?.modules.find(item=>item.id===mapping.module_id);
    return classRow&&moduleRow?[{mapping,classRow,moduleRow}]:[];
  });
  const hasPublicationActivities=publicationTargets.some(({moduleRow})=>(builderData?.activities??[]).some(activity=>activity.module_id===moduleRow.id));
  const releasedBatchIds=new Set((builderData?.batches??[]).filter(batch=>batch.status==="released").map(batch=>batch.id));
  const releasedActivityIds=new Set((builderData?.batchItems??[]).filter(item=>releasedBatchIds.has(item.batch_id)).map(item=>item.activity_id));
  function updateItem(index:number,patch:Partial<DraftItem>){setItems(current=>current.map((item,i)=>i===index?{...item,...patch}:item))}
  function updateActivityEditItem(index:number,patch:Partial<DraftItem>){
    setActivityEditItems(current=>current.map((item,i)=>i===index?{...item,...patch}:item));
  }
  async function openActivityEditor(activity:ActivityRow){
    setActivityEditorLoadingId(activity.id);
    try{
      const details=await getModuleActivityForEditing(activity.id);
      setActivityEditor(details);
      setActivityEditorReadOnly(releasedActivityIds.has(activity.id));
      setActivityEditTitle(details.title);
      setActivityEditInstructions(details.instructions);
      setActivityEditDueAt(details.due_at?new Date(new Date(details.due_at).getTime()-new Date(details.due_at).getTimezoneOffset()*60000).toISOString().slice(0,16):"");
      setActivityEditItems(details.questions.map(question=>({
        prompt:question.prompt,context:question.context,answer_type:question.answer_type,
        answer_options:question.answer_options??{},expected_answer:question.expected_answer,
        notes:question.notes,alternate_answers:question.alternate_answers,
      })));
    }catch(cause){
      notify(describeSupabaseError("Carregamento da atividade",cause),"error");
    }finally{
      setActivityEditorLoadingId(null);
    }
  }
  async function duplicateActivityForEditing(){
    if(!activityEditor||activityEditorSaving)return;
    setActivityEditorSaving(true);
    try{
      const copyTitle=(activityEditor.title.slice(0,145)+" — nova versão").slice(0,160);
      const copyId=await createModuleActivity({
        moduleId:activityEditor.module_id,
        title:copyTitle,
        instructions:activityEditor.instructions,
        dueAt:activityEditor.due_at,
        questions:activityEditor.questions.map(question=>({
          prompt:question.prompt,
          context:question.context||null,
          answer_type:question.answer_type,
          answer_options:question.answer_options,
          expected_answer:question.expected_answer||null,
          notes:question.notes||null,
          alternate_answers:question.alternate_answers,
        })),
      });
      const details=await getModuleActivityForEditing(copyId);
      setActivityEditor(details);
      setActivityEditorReadOnly(false);
      setActivityEditTitle(details.title);
      setActivityEditInstructions(details.instructions);
      setActivityEditDueAt(details.due_at?new Date(new Date(details.due_at).getTime()-new Date(details.due_at).getTimezoneOffset()*60000).toISOString().slice(0,16):"");
      setActivityEditItems(details.questions.map(question=>({
        prompt:question.prompt,context:question.context,answer_type:question.answer_type,
        answer_options:question.answer_options??{},expected_answer:question.expected_answer,
        notes:question.notes,alternate_answers:question.alternate_answers,
      })));
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("student:learning:");
      await refetchBuilder();
      notify("Nova versão criada. Agora você pode ajustar o formato e as orientações de cada questão.", "success");
    }catch(cause){
      notify(describeSupabaseError("Criação da nova versão",cause),"error");
    }finally{
      setActivityEditorSaving(false);
    }
  }
  async function saveActivityEdit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!activityEditor||activityEditorReadOnly||activityEditorSaving)return;
    if(!activityEditTitle.trim()){notify("Informe o título da atividade.","warning");return;}
    if(!activityEditItems.length||activityEditItems.some(item=>!item.prompt.trim()||!draftQuestionIsReady(item))){notify("Preencha os enunciados e configure as alternativas ou associações de cada questão.","warning");return;}
    setActivityEditorSaving(true);
    try{
      await updateModuleActivityWithQuestions({
        activityId:activityEditor.id,
        title:activityEditTitle.trim(),
        instructions:activityEditInstructions.trim(),
        dueAt:activityEditDueAt?new Date(activityEditDueAt).toISOString():null,
        questions:activityEditItems.map(item=>({
          prompt:item.prompt.trim(),context:item.context.trim()||null,answer_type:item.answer_type,
          answer_options:item.answer_options,expected_answer:item.expected_answer.trim()||null,
          notes:item.notes?.trim()||null,alternate_answers:item.alternate_answers??[],
        })),
      });
      setActivityEditor(null);
      invalidateCachedQueries("admin:activities:builder");
      await refetchBuilder();
      notify("Atividade atualizada.","success");
    }catch(cause){
      notify(describeSupabaseError("Edição da atividade",cause),"error");
    }finally{
      setActivityEditorSaving(false);
    }
  }
  async function createCourse(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(creatingCourse||!courseName.trim())return;
    const normalized=courseName.trim().toLocaleLowerCase("pt-BR");
    if((builderData?.courses??[]).some(course=>course.name.trim().toLocaleLowerCase("pt-BR")===normalized)){
      notify("Já existe um curso com esse nome.","warning");return;
    }
    setCreatingCourse(true);
    try{
      const createdCourse=await createActivityCourse(courseName.trim());
      setModuleCourseId(createdCourse.id);
      setCourseName("");setCreateCourseOpen(false);
      invalidateCachedQueries("admin:activities:builder");
      await refetchBuilder();
      notify("Curso criado. Agora você pode cadastrar módulos nele.","success");
    }catch(cause){
      notify(describeSupabaseError("Criação do curso",cause),"error");
    }finally{setCreatingCourse(false)}
  }
  function openEditCourse(course:CourseRow){
    setEditingCourse(course);
    setCourseEditName(course.name);
  }
  async function saveCourseEdit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!editingCourse||savingCourseEdit||!courseEditName.trim())return;
    const normalized=courseEditName.trim().toLocaleLowerCase("pt-BR");
    if(activeCourses.some(course=>course.id!==editingCourse.id&&course.name.trim().toLocaleLowerCase("pt-BR")===normalized)){
      notify("Já existe um curso ativo com esse nome.","warning");return;
    }
    setSavingCourseEdit(true);
    try{
      await updateActivityCourse(editingCourse.id,courseEditName.trim());
      setEditingCourse(null);
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:list");
      await refetchBuilder();
      notify("Curso atualizado.","success");
    }catch(cause){notify(describeSupabaseError("Edição do curso",cause),"error")}
    finally{setSavingCourseEdit(false)}
  }
  function openEditModule(module:ModuleRow){
    setEditingModule(module);
    setModuleEditTitle(moduleTopic(module.title));
  }
  async function saveModuleEdit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!editingModule||savingModuleEdit)return;
    const title=moduleEditTitle.trim()||"Módulo "+editingModule.position;
    setSavingModuleEdit(true);
    try{
      await updateActivityModule(editingModule.id,title);
      setEditingModule(null);
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:list");
      invalidateCachedQueries("classes:detail:");
      await refetchBuilder();
      notify("Módulo atualizado.","success");
    }catch(cause){notify(describeSupabaseError("Edição do módulo",cause),"error")}
    finally{setSavingModuleEdit(false)}
  }
  async function archiveCourse(course:CourseRow){
    if(archivingId)return;
    const accepted=await confirm({
      title:"Excluir curso?",
      description:"O curso será arquivado e deixará de aparecer na biblioteca ativa. Módulos, atividades, lotes liberados, respostas e devolutivas dos alunos serão preservados e poderão ser restaurados.",
      confirmLabel:"Excluir curso",
      tone:"warning",
      icon:"fa-box-archive",
    });
    if(!accepted)return;
    setArchivingId(course.id);
    try{
      await archiveActivityCourse(course.id);
      if(moduleCourseId===course.id){setModuleCourseId("");setModuleId("");}
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:list");
      invalidateCachedQueries("classes:detail:");
      const refreshed=await refetchBuilder();
      if(moduleCourseId===course.id)setModuleCourseId(refreshed.courses.find(item=>!item.archived_at)?.id??"");
      notify("Curso removido da biblioteca ativa. O histórico dos alunos foi preservado.","success");
    }catch(cause){notify(describeSupabaseError("Arquivamento do curso",cause),"error")}
    finally{setArchivingId(null)}
  }
  async function restoreCourse(course:CourseRow){
    if(archivingId)return;
    setArchivingId(course.id);
    try{
      await restoreActivityCourse(course.id);
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:list");
      await refetchBuilder();
      setModuleCourseId(course.id);
      setShowArchived(false);
      notify("Curso e módulos restaurados.","success");
    }catch(cause){notify(describeSupabaseError("Restauração do curso",cause),"error")}
    finally{setArchivingId(null)}
  }
  async function archiveModule(module:ModuleRow){
    if(archivingId)return;
    const accepted=await confirm({
      title:"Arquivar módulo?",
      description:"“"+(moduleTopic(module.title)||"Módulo "+module.position)+"” deixará de aparecer para novas atividades e vínculos. Atividades, lotes já liberados e histórico dos alunos serão preservados.",
      confirmLabel:"Arquivar módulo",
      tone:"warning",
      icon:"fa-box-archive",
    });
    if(!accepted)return;
    setArchivingId(module.id);
    try{
      await archiveActivityModule(module.id,new Date().toISOString());
      if(moduleId===module.id)setModuleId("");
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:list");
      invalidateCachedQueries("classes:detail:");
      await refetchBuilder();
      notify("Módulo arquivado. O histórico dos alunos foi preservado.","success");
    }catch(cause){notify(describeSupabaseError("Arquivamento do módulo",cause),"error")}
    finally{setArchivingId(null)}
  }
  async function restoreModule(module:ModuleRow){
    if(archivingId)return;
    setArchivingId(module.id);
    try{
      await restoreActivityModule(module.id);
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("classes:list");
      invalidateCachedQueries("classes:detail:");
      await refetchBuilder();
      notify("Módulo restaurado.","success");
    }catch(cause){notify(describeSupabaseError("Restauração do módulo",cause),"error")}
    finally{setArchivingId(null)}
  }
  async function createModule(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(creatingModule)return;
    const selectedCourseId=selectedModuleCourseId;
    if(!selectedCourseId){notify("Crie ou selecione um curso antes de cadastrar o módulo.","warning");return;}
    setCreatingModule(true);
    try{
      const position=nextModulePosition;
      const generatedTitle=moduleTitle.trim()||"Módulo "+position;
      const createdModule=await createActivityModule(selectedCourseId,generatedTitle,position);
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
    event.preventDefault();if(!moduleId)return;
    if(items.some(item=>!item.prompt.trim()||!draftQuestionIsReady(item))){notify("Preencha os enunciados e configure as alternativas ou associações de cada questão.","warning");return;}
    setCreating(true);
    try{
      await createModuleActivity({
        moduleId,
        title:title.trim(),
        instructions:instructions.trim(),
        dueAt:dueAt?new Date(dueAt).toISOString():null,
        questions:items.map(item=>({
          prompt:item.prompt.trim(),context:item.context.trim()||null,answer_type:item.answer_type,
          answer_options:item.answer_options,expected_answer:item.expected_answer.trim()||null,
          notes:item.notes?.trim()||null,alternate_answers:item.alternate_answers??[],
        })),
      });
      setTitle("");setInstructions("");setDueAt("");setModuleId("");setItems([createEmptyDraftItem()]);
      invalidateCachedQueries("student:learning:");invalidateCachedQueries("home:dashboard:");invalidateCachedQueries("admin:activities:builder");
      await Promise.all([refetchBuilder(),refetch().catch(()=>undefined)]);
      notify("Atividade salva no módulo. Agora selecione a turma e use “Liberar selecionadas” para disponibilizá-la ao aluno.","success");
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
  async function publishSelectedActivities(classId:string,moduleId:string,selectionKey:string){
    if(creatingBatchKey)return;
    const targetClass=builderData?.classes.find(item=>item.id===classId);
    if(!targetClass||!["active","planned"].includes(targetClass.status)){
      notify("Turmas pausadas ou encerradas não recebem novas atividades.","warning");return;
    }
    if(builderData?.modules.find(module=>module.id===moduleId)?.archived_at){
      notify("Restaure o módulo antes de liberar atividades.","warning");return;
    }
    const activityIds=batchSelection[selectionKey]??[];
    if(!activityIds.length||activityIds.length>4)return;
    setCreatingBatchKey(selectionKey);
    try{
      const released=await publishModuleActivitiesToClass(classId,moduleId,activityIds);
      setBatchSelection(current=>({...current,[selectionKey]:[]}));
      invalidateCachedQueries("admin:activities:builder");
      invalidateCachedQueries("student:learning:");
      invalidateCachedQueries("home:dashboard:");
      await refetchBuilder();
      notify((released?.activity_count??activityIds.length)+" atividade(s) liberada(s) para "+targetClass.name+".","success");
    }catch(cause){
      notify(describeSupabaseError("Liberação das atividades",cause),"error");
    }finally{
      setCreatingBatchKey(null);
    }
  }
  async function releaseBatch(batchId:string){
    const targetBatch=builderData?.batches.find(batch=>batch.id===batchId);
    const targetClass=targetBatch?builderData?.classes.find(item=>item.id===targetBatch.class_id):undefined;
    if(targetClass&&!["active","planned"].includes(targetClass.status)){
      notify("Turmas pausadas ou encerradas não recebem novas atividades.","warning");return;
    }
    if(targetBatch&&builderData?.modules.find(module=>module.id===targetBatch.module_id)?.archived_at){
      notify("Restaure o módulo antes de liberar este lote.","warning");return;
    }
    setReleasingBatchId(batchId);
    try{
      const released=await releaseActivityBatch(batchId);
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
  async function publish(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!selected||!selectedActivity)return;
    const questions=selectedActivity.activity_items??[];
    const currentKeys=currentResponseAnswers;
    const payload:ActivityItemEvaluationFeedback[]=[];
    for(const item of questions){
      const alreadyCorrect=selected.attempt_number>1
        && !Object.prototype.hasOwnProperty.call(currentKeys,item.id)
        && previousItemFeedbackById.get(item.id)?.result==="correct";
      if(alreadyCorrect){
        const previous=previousItemFeedbackById.get(item.id)!;
        payload.push({activity_item_id:item.id,result:"correct",feedback:previous.feedback??""});
        continue;
      }
      const itemResult=itemResults[item.id];
      if(itemResult!=="correct"&&itemResult!=="needs_revision"){
        notify("Marque cada questão como correta ou precisa revisar.","warning");
        return;
      }
      payload.push({activity_item_id:item.id,result:itemResult,feedback:(itemComments[item.id]??"").trim()});
    }
    if(payload.length!==questions.length){
      notify("Não foi possível montar a correção completa desta atividade.","error");
      return;
    }
    setSaving(true);
    try{
      await publishTeacherEvaluation(selected.id,feedback.trim(),payload);
      setSelected(null);setFeedback("");setItemResults({});setItemComments({});
      invalidateCachedQueries("home:dashboard:");invalidateCachedQueries("student:learning:");
      await refetch();
      notify("Correção por questão enviada. O aluno será avisado e só precisará refazer os itens marcados para revisão.","success");
    }catch(e){notify(describeSupabaseError("Envio da correção",e),"error")}finally{setSaving(false)}
  }
  const sectionMeta = activitySectionMeta[section];
  return <section className="feature-page activity-subpage">
    <header className="activity-subpage-heading">
      <button type="button" className="activity-back-link" onClick={onBack}>
        <i className="fa-solid fa-arrow-left" aria-hidden="true"/> Voltar para Mais
      </button>
      <span className="section-heading__eyebrow">{sectionMeta.eyebrow}</span>
      <PageTitle title={sectionMeta.title} />
      <p>{sectionMeta.description}</p>
    </header>
    {builderError?<p className="inline-error" role="alert">{describeSupabaseError("Carregamento do formulário",builderError)}</p>:null}
    <div className="activity-accordion-list activity-subpage__content">
      {section === "courses" ? (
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
                <small>A numeração é definida automaticamente dentro do curso selecionado.</small>
              </div>
            </div>
            <form className="activity-module-create" onSubmit={createModule}>
              <div className="activity-module-course-row">
                <FormField label="Curso" htmlFor="module-course">
                  <select id="module-course" value={selectedModuleCourseId} onChange={event=>{setModuleCourseId(event.target.value);setModuleId("");setModuleTitle("");}} required>
                    <option value="">Selecione um curso</option>
                    {activeCourses.map(course=><option key={course.id} value={course.id}>{course.name}</option>)}
                  </select>
                </FormField>
                <details className="activity-course-actions-menu">
                  <summary aria-label="Abrir ações do curso" title="Ações do curso">
                    <i className="fa-solid fa-plus" aria-hidden="true"/>
                  </summary>
                  <div className="activity-course-actions-menu__panel" role="group" aria-label="Ações do curso">
                    <button type="button" className="activity-course-actions-menu__action" onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");setCreateCourseOpen(true);}}>
                      <i className="fa-solid fa-plus" aria-hidden="true"/><span>Adicionar</span>
                    </button>
                    <button type="button" className="activity-course-actions-menu__action" disabled={!selectedModuleCourse} onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");if(selectedModuleCourse)openEditCourse(selectedModuleCourse);}}>
                      <i className="fa-solid fa-pen" aria-hidden="true"/><span>Editar</span>
                    </button>
                    <button type="button" className="activity-course-actions-menu__action activity-course-actions-menu__action--danger" disabled={!selectedModuleCourse||archivingId!==null} onClick={event=>{event.currentTarget.closest("details")?.removeAttribute("open");if(selectedModuleCourse)void archiveCourse(selectedModuleCourse);}}>
                      <i className="fa-solid fa-trash" aria-hidden="true"/><span>Excluir</span>
                    </button>
                  </div>
                </details>
              </div>
              <FormField label="Tema do módulo" htmlFor="module-title" optional hint="Opcional. Sem um tema, o Buddy Class mantém apenas a numeração.">
                <input id="module-title" value={moduleTitle} onChange={event=>setModuleTitle(event.target.value)} maxLength={120} placeholder="Ex.: Apresentações pessoais"/>
              </FormField>
              <div className="activity-module-create-card__footer">
                <p>A numeração seguirá automaticamente a sequência do curso selecionado.</p>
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
                    return <div className={moduleId===module.id?"activity-module-catalog__item is-selected":"activity-module-catalog__item"} key={module.id}>
                      <button type="button" className="activity-module-catalog__select" onClick={()=>{setModuleId(module.id);setModuleCourseId(module.course_id);}} aria-label={"Selecionar módulo "+formatModuleNumber(module.position)}>
                        <span className="activity-module-catalog__number">{formatModuleNumber(module.position)}</span>
                        <span className="activity-module-catalog__copy"><strong>{topic||"Módulo"}</strong><small>{count} atividade(s) cadastrada(s)</small></span>
                        <i className="fa-solid fa-chevron-right activity-module-catalog__arrow" aria-hidden="true"/>
                      </button>
                      <div className="activity-module-catalog__actions">
                        <Button type="button" variant="ghost" className="activity-module-action" onClick={()=>openEditModule(module)} aria-label="Editar módulo" title="Editar módulo">
                          <i className="fa-solid fa-pen" aria-hidden="true"/>
                        </Button>
                        <Button type="button" variant="ghost" className="activity-module-action activity-module-action--archive" onClick={()=>void archiveModule(module)} disabled={archivingId!==null} aria-label="Arquivar módulo" title="Arquivar módulo">
                          <i className="fa-solid fa-box-archive" aria-hidden="true"/>
                        </Button>
                      </div>
                    </div>;
                  })}
                </div>
              ) : (
                <p className="form-hint">Nenhum módulo cadastrado neste curso. Adicione o primeiro acima.</p>
              )
            }
            <Button
              type="button"
              variant="secondary"
              className="activity-archive-toggle"
              onClick={()=>setShowArchived(value=>!value)}
              aria-expanded={showArchived}
              aria-controls="activity-archived-items"
            >
              <i className={"fa-solid "+(showArchived?"fa-chevron-up":"fa-box-archive")} aria-hidden="true"/>
              <span className="activity-archive-toggle__content">
                <span>{showArchived?"Ocultar arquivados":"Ver itens arquivados"}</span>
                <span className="activity-archive-toggle__count">{archivedCourses.length+archivedModules.length}</span>
              </span>
            </Button>
            {showArchived ? (
              <div className="activity-archived-list" id="activity-archived-items">
                {archivedCourses.map(course=>(
                  <article className="activity-archived-item" key={course.id}>
                    <span className="activity-archived-item__icon"><i className="fa-solid fa-book" aria-hidden="true"/></span>
                    <span className="activity-archived-item__copy"><strong>{course.name}</strong><small>Curso arquivado · {(builderData?.modules??[]).filter(module=>module.course_id===course.id).length} módulo(s) preservado(s)</small></span>
                    <Button type="button" variant="secondary" className="activity-restore-button" onClick={()=>void restoreCourse(course)} disabled={archivingId!==null}>
                      <i className="fa-solid fa-rotate-left" aria-hidden="true"/> Restaurar
                    </Button>
                  </article>
                ))}
                {archivedModules.map(module=>{
                  const course=builderData?.courses.find(item=>item.id===module.course_id);
                  return <article className="activity-archived-item" key={module.id}>
                    <span className="activity-archived-item__icon"><i className="fa-solid fa-layer-group" aria-hidden="true"/></span>
                    <span className="activity-archived-item__copy"><strong>{moduleTopic(module.title)||"Módulo "+formatModuleNumber(module.position)}</strong><small>{course?.name??"Curso"} · módulo arquivado</small></span>
                    <Button type="button" variant="secondary" className="activity-restore-button" onClick={()=>void restoreModule(module)} disabled={archivingId!==null}>
                      <i className="fa-solid fa-rotate-left" aria-hidden="true"/> Restaurar
                    </Button>
                  </article>;
                })}
                {!archivedCourses.length&&!archivedModules.length?<p className="form-hint">Nenhum curso ou módulo arquivado.</p>:null}
              </div>
            ) : null}
          </div>
        </div>
      </details>
      ) : null}
      {section === "create" ? (
      <details className="activity-accordion" open>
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
            {activeModules.map(module=>{
              const course=activeCourses.find(item=>item.id===module.course_id);
              const topic=moduleTopic(module.title);
              return <option key={module.id} value={module.id}>{course?.name??"Curso"} · {formatModuleNumber(module.position)}{topic?" — "+topic:""}</option>;
            })}
          </select>
        </FormField>
        <FormField label="Prazo" htmlFor="activity-due" optional>
          <input id="activity-due" type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)}/>
        </FormField>
        <div className="activity-items-heading"><strong>Perguntas</strong><button type="button" className="text-button" onClick={()=>setItems(v=>v.length<30?[...v,createEmptyDraftItem()]:v)} disabled={items.length>=30}><i className="fa-solid fa-plus"/> Adicionar pergunta</button></div>
        {items.map((item,index)=><QuestionEditorCard
          key={index} item={item} index={index} prefix="activity-new" 
          onChange={patch=>updateItem(index,patch)}
          onRemove={items.length>1?()=>setItems(current=>current.filter((_,i)=>i!==index)):undefined}
        />)}
        <p className="form-hint">A atividade pertence ao módulo, não a uma turma. Depois, vincule o módulo às turmas e libere o conteúdo em lotes de até quatro atividades.</p>
        <Button type="submit" isLoading={creating} loadingLabel="Salvando..." disabled={!builderData?.modules.length||!moduleId||!title.trim()||items.some(item=>!item.prompt.trim()||!draftQuestionIsReady(item))}>Salvar atividade</Button>
        {!builderLoading&&!builderData?.modules.length?<p className="form-hint">Cadastre um módulo antes de criar atividades.</p>:null}
        </form>
      </details>
      ) : null}
      {section === "responses" ? (
      <details className="activity-accordion" open>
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
          return <button type="button" className="student-row activity-response-row" key={r.id} onClick={()=>selectResponse(r)}>
            <span className="student-row__avatar"><i className={published?"fa-solid fa-check":"fa-solid fa-file-pen"}/></span><span className="student-row__copy"><strong>{studentName(r)}</strong><small>{relationOne(r.activity)?.title??"Atividade"} · Tentativa {r.attempt_number} · {new Date(r.submitted_at).toLocaleDateString("pt-BR")}</small></span><span className={published?"status-pill status-pill--active":"status-pill"}>{published?"Enviada":"Corrigir"}</span>
          </button>;
        })}</div>}
        </section>
      </details>
      ) : null}
      {section === "published" ? (
      <details className="activity-accordion" open>
        <summary className="activity-accordion__summary">
          <span className="activity-accordion__copy">
            <span className="section-heading__eyebrow">PUBLICAÇÃO PARA AS TURMAS</span>
            <strong>Atividades cadastradas</strong>
            <small>Libere manualmente o próximo conteúdo após cada aula.</small>
          </span>
          <i className="fa-solid fa-chevron-down activity-accordion__chevron" aria-hidden="true"/>
        </summary>
        <section className="activity-accordion__body activity-accordion__body--release activity-release-board">
          <p className="activity-release-board__hint">A liberação é manual e por turma: depois da aula, selecione as atividades do próximo lote e publique. O aluno só verá o conteúdo depois dessa confirmação.</p>
          {builderLoading ? <ListSkeleton rows={3}/> :
            builderError ? <p className="inline-error" role="alert">{describeSupabaseError("Lotes de atividades",builderError)}</p> :
            !builderData?.classModules.length ? (
              <EmptyState icon="fa-layer-group" title="Nenhum módulo vinculado às turmas" description="Abra Turmas, escolha um grupo e vincule os módulos que ele deve receber."/>
            ) : !publicationTargets.length ? (
              <EmptyState icon="fa-triangle-exclamation" title="Não encontramos vínculos válidos" description="Revise os módulos vinculados às turmas para continuar com a publicação."/>
            ) : !hasPublicationActivities ? (
              <EmptyState icon="fa-file-circle-plus" title="Nenhuma atividade cadastrada" description="Cadastre a primeira atividade em Nova atividade. Depois, selecione a turma e libere o conteúdo diretamente."/>
            ) : (
              <div className="activity-release-board__classes">
                {publicationTargets.map(({classRow,moduleRow}) => {
                  const selectionKey=classRow.id+":"+moduleRow.id;
                  const pairBatches=builderData.batches
                    .filter((batch)=>batch.class_id===classRow.id&&batch.module_id===moduleRow.id)
                    .sort((a,b)=>a.batch_number-b.batch_number);
                  const nextDraftId=pairBatches.find((batch)=>batch.status==="draft")?.id;
                  const pairBatchIds=new Set(pairBatches.map((batch)=>batch.id));
                  const assignedActivityIds=new Set(
                    builderData.batchItems.filter((item)=>pairBatchIds.has(item.batch_id)).map((item)=>item.activity_id)
                  );
                  const moduleArchived=Boolean(moduleRow.archived_at);
                  const moduleActivities=builderData.activities.filter((activity)=>activity.module_id===moduleRow.id);
                  const availableActivities=moduleArchived?[]:moduleActivities.filter((activity)=>!assignedActivityIds.has(activity.id));
                  const selectedIds=batchSelection[selectionKey]??[];
                  return (
                    <section className="activity-class-group activity-module-group" key={selectionKey}>
                      <div className="activity-class-group__heading">
                        <div><strong>{moduleTopic(moduleRow.title)||"Módulo "+formatModuleNumber(moduleRow.position)}</strong><small>{classRow.name} · {builderData.courses.find(course=>course.id===moduleRow.course_id)?.name??"Curso"} · módulo {formatModuleNumber(moduleRow.position)}</small></div>
                        <span className={"status-pill status-pill--"+classRow.status}>Turma {classStatusLabel(classRow.status).toLocaleLowerCase("pt-BR")} · {moduleActivities.length} atividade(s)</span>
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
                                  {batchActivities.map((activity)=><div className="activity-batch-item activity-batch-item--managed" key={activity.id}>
                                    <span>{activity.title}</span>
                                    <small>{batch.status==="released"?"Liberada para esta turma":"Aguardando liberação"}</small>
                                    <Button type="button" variant="ghost" className="activity-item-view-button"
                                      onClick={()=>void openActivityEditor(activity)}
                                      disabled={activityEditorLoadingId===activity.id}>
                                      {activityEditorLoadingId===activity.id?"Abrindo...":"Ver atividade"}
                                    </Button>
                                  </div>)}
                                </div>
                                {batch.status==="draft" ? (
                                  <button type="button" className="activity-batch-release" onClick={()=>void releaseBatch(batch.id)} disabled={!isNextDraft||!batchActivities.length||releasingBatchId!==null||moduleArchived}>
                                    {moduleArchived?"Restaure o módulo para liberar":releasingBatchId===batch.id?"Liberando...":isNextDraft?"Liberar lote para a turma":"Libere o lote anterior primeiro"}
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
                            <strong>Conteúdo do módulo ainda não liberado nesta turma</strong>
                            <small>Selecione até quatro atividades e libere todas de uma vez. Turmas planejadas também podem receber conteúdo.</small>
                          </div>
                          {["active","planned"].includes(classRow.status) ? (
                            <>
                              {availableActivities.map((activity)=><div className="activity-module-pick" key={activity.id}>
                                <input type="checkbox" checked={selectedIds.includes(activity.id)} disabled={!selectedIds.includes(activity.id)&&selectedIds.length>=4}
                                  onChange={()=>toggleBatchActivity(selectionKey,activity.id)} aria-label={"Selecionar "+activity.title}/>
                                <span><strong>{activity.title}</strong><small>{activity.active?"Já liberada em outra turma":"Pronta para liberar"}</small></span>
                                <Button type="button" variant="ghost" className="activity-item-view-button"
                                  onClick={()=>void openActivityEditor(activity)}
                                  disabled={activityEditorLoadingId===activity.id}>
                                  {activityEditorLoadingId===activity.id?"Abrindo...":releasedActivityIds.has(activity.id)?"Ver":"Editar"}
                                </Button>
                              </div>)}
                              <button type="button" className="activity-batch-release"
                                onClick={()=>void publishSelectedActivities(classRow.id,moduleRow.id,selectionKey)}
                                disabled={!selectedIds.length||creatingBatchKey!==null||moduleArchived}>
                                {creatingBatchKey===selectionKey?"Liberando...":"Liberar selecionadas ("+selectedIds.length+"/4)"}
                              </button>
                            </>
                          ) : (
                            <>
                              <div className="activity-batch-items">
                                {availableActivities.map(activity=><div className="activity-batch-item activity-batch-item--managed" key={activity.id}>
                                  <span>{activity.title}</span><small>Turma {classStatusLabel(classRow.status).toLocaleLowerCase("pt-BR")}</small>
                                  <Button type="button" variant="ghost" className="activity-item-view-button" onClick={()=>void openActivityEditor(activity)}>Ver atividade</Button>
                                </div>)}
                              </div>
                              <p className="activity-batch-empty">Esta turma está {classStatusLabel(classRow.status).toLocaleLowerCase("pt-BR")}. Altere a situação para Planejada ou Ativa para liberar novas atividades.</p>
                            </>
                          )}
                        </div>
                      ) : <p className="activity-batch-empty">{moduleArchived?"Este módulo está arquivado. Restaure-o para liberar novos conteúdos.":moduleActivities.length===0?"Nenhuma atividade cadastrada neste módulo. Abra Nova atividade para adicionar conteúdo.":"Todas as atividades deste módulo já foram vinculadas a esta turma."}</p>}
                    </section>
                  );
                })}

              </div>
            )}
        </section>
      </details>
      ) : null}
    </div>
    {activityEditor?<Modal
      title={activityEditorReadOnly?"Visualizar atividade":"Editar atividade"}
      description={activityEditorReadOnly?"Esta atividade já foi liberada e possui histórico. Duplique-a para criar uma nova versão editável sem alterar as respostas existentes.":"Revise o título, as orientações, os formatos de resposta e o gabarito antes de liberar aos alunos."}
      eyebrow="CONTEÚDO DO MÓDULO"
      icon="fa-clipboard-list"
      className="activity-editor-modal"
      onClose={()=>{if(!activityEditorSaving)setActivityEditor(null)}}
      closeOnBackdrop={!activityEditorSaving}
      footer={<>
        <Button type="button" variant="secondary" disabled={activityEditorSaving} onClick={()=>setActivityEditor(null)}>Fechar</Button>
        {activityEditorReadOnly?<Button type="button" isLoading={activityEditorSaving} loadingLabel="Criando cópia..." onClick={()=>void duplicateActivityForEditing()}>Duplicar para editar</Button>:<Button type="submit" form="module-activity-editor-form" isLoading={activityEditorSaving} loadingLabel="Salvando...">Salvar alterações</Button>}
      </>}
    >
      {activityEditorReadOnly?<div className="activity-editor-lock"><i className="fa-solid fa-lock" aria-hidden="true"/> Conteúdo somente para consulta. Depois da primeira liberação, a edição fica bloqueada para não alterar atividades já respondidas ou em andamento.</div>:null}
      <form id="module-activity-editor-form" className="activity-builder activity-editor-form" onSubmit={saveActivityEdit}>
        <FormField label="Título da atividade" htmlFor="activity-edit-title">
          <input id="activity-edit-title" value={activityEditTitle} onChange={event=>setActivityEditTitle(event.target.value)} maxLength={160} required disabled={activityEditorReadOnly}/>
        </FormField>
        <FormField label="Orientação geral" htmlFor="activity-edit-instructions" optional>
          <textarea id="activity-edit-instructions" rows={3} value={activityEditInstructions} onChange={event=>setActivityEditInstructions(event.target.value)} maxLength={3000} disabled={activityEditorReadOnly}/>
        </FormField>
        <FormField label="Prazo" htmlFor="activity-edit-due" optional>
          <input id="activity-edit-due" type="datetime-local" value={activityEditDueAt} onChange={event=>setActivityEditDueAt(event.target.value)} disabled={activityEditorReadOnly}/>
        </FormField>
        <div className="activity-editor-questions">
          <div className="activity-editor-questions__heading">
            <strong>Questões e respostas de referência</strong>
            <small>{activityEditItems.length} questão(ões)</small>
          </div>
          {activityEditItems.map((item,index)=><QuestionEditorCard
            key={activityEditor.id+"-"+index} item={item} index={index} prefix="activity-edit"
            editorStyle readOnly={activityEditorReadOnly}
            onChange={patch=>updateActivityEditItem(index,patch)}
            onRemove={!activityEditorReadOnly&&activityEditItems.length>1?()=>setActivityEditItems(current=>current.filter((_,i)=>i!==index)):undefined}
          />)}
          {!activityEditorReadOnly?<Button type="button" variant="secondary" onClick={()=>setActivityEditItems(current=>current.length<30?[...current,createEmptyDraftItem()]:current)} disabled={activityEditItems.length>=30}>
            <i className="fa-solid fa-plus" aria-hidden="true"/> Adicionar questão
          </Button>:null}
        </div>
      </form>
    </Modal>:null}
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
      </form>
    </Modal>:null}
    {editingCourse?<Modal
      title="Editar curso"
      description="Atualize o nome do curso sem alterar os módulos e o histórico já criado."
      eyebrow="BIBLIOTECA"
      icon="fa-book-open"
      className="activity-course-modal"
      onClose={()=>{if(!savingCourseEdit)setEditingCourse(null)}}
      closeOnBackdrop={!savingCourseEdit}
      footer={<>
        <Button type="button" variant="secondary" disabled={savingCourseEdit} onClick={()=>setEditingCourse(null)}>Cancelar</Button>
        <Button type="submit" form="activity-edit-course-form" isLoading={savingCourseEdit} loadingLabel="Salvando...">Salvar alterações</Button>
      </>}
    >
      <form id="activity-edit-course-form" className="activity-course-form" onSubmit={saveCourseEdit}>
        <FormField label="Nome do curso" htmlFor="course-edit-name">
          <input id="course-edit-name" value={courseEditName} onChange={event=>setCourseEditName(event.target.value)} maxLength={120} required/>
        </FormField>
      </form>
    </Modal>:null}
    {editingModule?<Modal
      title="Editar módulo"
      description={"Altere o tema do módulo "+formatModuleNumber(editingModule.position)+". Deixe vazio para manter apenas a numeração."}
      eyebrow="BIBLIOTECA"
      icon="fa-layer-group"
      className="activity-course-modal"
      onClose={()=>{if(!savingModuleEdit)setEditingModule(null)}}
      closeOnBackdrop={!savingModuleEdit}
      footer={<>
        <Button type="button" variant="secondary" disabled={savingModuleEdit} onClick={()=>setEditingModule(null)}>Cancelar</Button>
        <Button type="submit" form="activity-edit-module-form" isLoading={savingModuleEdit} loadingLabel="Salvando...">Salvar alterações</Button>
      </>}
    >
      <form id="activity-edit-module-form" className="activity-course-form" onSubmit={saveModuleEdit}>
        <FormField label="Curso" htmlFor="module-edit-course">
          <input id="module-edit-course" value={builderData?.courses.find(course=>course.id===editingModule.course_id)?.name??"Curso"} disabled/>
        </FormField>
        <FormField label="Tema do módulo" htmlFor="module-edit-title" optional hint="O número do módulo é controlado automaticamente.">
          <input id="module-edit-title" value={moduleEditTitle} onChange={event=>setModuleEditTitle(event.target.value)} maxLength={120} placeholder={"Módulo "+editingModule.position}/>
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
      {selectedEvaluation&&!selectedEvaluation.item_feedback.length?<div className="student-feedback">
        <strong>Correção anterior</strong>
        <p>Esta devolutiva foi publicada antes da correção por questão. O histórico geral foi preservado.</p>
        {selectedEvaluation.feedback?<p>{selectedEvaluation.feedback}</p>:null}
      </div>:null}
      <div className="activity-answer-review">
        {(selectedActivity?.activity_items??[]).map((item,index)=>{
          const answer=currentResponseAnswers[item.id];
          const previousAnswer=previousResponseAnswers[item.id];
          const currentEvaluation=selectedItemFeedbackById.get(item.id);
          const previousItemFeedback=previousItemFeedbackById.get(item.id);
          const hasCurrentAnswer=Object.prototype.hasOwnProperty.call(currentResponseAnswers,item.id);
          const lockedCorrect=!selectedEvaluation&&selected.attempt_number>1&&!hasCurrentAnswer&&previousItemFeedback?.result==="correct";
          const displayedAnswer=hasCurrentAnswer?answer:lockedCorrect?previousAnswer:answer;
          return <article className={lockedCorrect?"student-answer student-answer--locked":"student-answer student-answer--review"} key={item.id}>
            <span>PERGUNTA {index+1}</span>
            <strong>{item.prompt}</strong>
            {item.context?<small>{item.context}</small>:null}
            {item.answer_type==="multiple_choice"?(
              <div className="teacher-answer-review__choices" aria-label="Alternativas, resposta do aluno e gabarito">
                {(item.answer_options?.choices??[]).map((choice,choiceIndex)=>{
                  const isStudentChoice=answerValuesMatch(displayedAnswer,choice);
                  const isCorrectChoice=answerValuesMatch(relationOne(item.answer_key)?.expected_answer,choice);
                  const stateClass=isCorrectChoice?"is-correct":isStudentChoice?"is-student-incorrect":"";
                  return <div className={"teacher-answer-review__choice "+stateClass} key={choice}>
                    <span className="teacher-answer-review__choice-marker" aria-hidden="true">
                      {isCorrectChoice?<i className="fa-solid fa-check"/>:isStudentChoice?<i className="fa-solid fa-circle-dot"/>:choiceIndex+1}
                    </span>
                    <span className="teacher-answer-review__choice-copy">{choice}</span>
                    <span className="teacher-answer-review__choice-labels">
                      {isStudentChoice?<small className="is-student">Sua resposta</small>:null}
                      {isCorrectChoice?<small className="is-correct">Resposta correta</small>:null}
                    </span>
                  </div>;
                })}
                {!relationOne(item.answer_key)?.expected_answer?<small className="teacher-answer-review__missing-key">Gabarito não cadastrado para esta questão.</small>:null}
              </div>
            ):item.answer_type==="matching"?(
              <div className="teacher-answer-review__matching" aria-label="Associações respondidas e gabarito">
                {(item.answer_options?.left_items??[]).map(left=>{
                  const studentMatch=displayedAnswer&&typeof displayedAnswer==="object"&&!Array.isArray(displayedAnswer)
                    ?String((displayedAnswer as Record<string,unknown>)[left]??""):"";
                  const expectedMatch=parseMatchingAnswer(relationOne(item.answer_key)?.expected_answer??"")[left]??"";
                  const hasExpectedMatch=Boolean(expectedMatch.trim());
                  const isMatchCorrect=hasExpectedMatch&&answerValuesMatch(expectedMatch,studentMatch);
                  return <div className={"teacher-answer-review__match "+(isMatchCorrect?"is-correct":hasExpectedMatch?"is-incorrect":"")} key={left}>
                    <strong>{left}</strong>
                    <div className="teacher-answer-review__match-values">
                      <div>
                        <small>Sua resposta</small>
                        <span>{studentMatch||"Não respondido"}</span>
                      </div>
                      <div>
                        <small>Resposta correta</small>
                        <span>{expectedMatch||"Gabarito não cadastrado"}</span>
                      </div>
                    </div>
                  </div>;
                })}
              </div>
            ):(
              <div className="teacher-answer-review__text">
                <div className="teacher-answer-review__text-value is-student">
                  <small>Resposta do aluno</small>
                  <p>{displayedAnswer===undefined?"Não respondido":formatAnswerValue(displayedAnswer)}</p>
                </div>
                {relationOne(item.answer_key)?.expected_answer?<div className="teacher-answer-review__text-value is-correct">
                  <small>Resposta correta</small>
                  <p>{formatExpectedAnswer(relationOne(item.answer_key)?.expected_answer??"")}</p>
                </div>:null}
              </div>
            )}
            {selectedEvaluation?(
              currentEvaluation?<div className="activity-item-evaluation-result">
                <span className={currentEvaluation.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"}>
                  {currentEvaluation.result==="correct"?"Correto":"Precisa revisar"}
                </span>
                {currentEvaluation.feedback?<p>{currentEvaluation.feedback}</p>:null}
              </div>:null
            ):lockedCorrect?(
              <div className="activity-item-evaluation-result">
                <span className="status-pill status-pill--active">Correto — resposta mantida</span>
                {previousItemFeedback?.feedback?<p>{previousItemFeedback.feedback}</p>:null}
              </div>
            ):(
              <>
                {previousItemFeedback?.result==="needs_revision"?<div className="activity-item-prior-feedback">
                  <small>Orientação da correção anterior</small>
                  <p>{previousItemFeedback.feedback||"Revise esta resposta e tente novamente."}</p>
                </div>:null}
                <div className="activity-item-evaluation-controls" role="group" aria-label={"Correção da questão "+(index+1)}>
                  <button type="button"
                    className={itemResults[item.id]==="correct"?"activity-item-evaluation-choice is-selected is-correct":"activity-item-evaluation-choice"}
                    aria-pressed={itemResults[item.id]==="correct"}
                    onClick={()=>setItemResults(old=>toggleEvaluationResult(old,item.id,"correct"))}>
                    <i className="fa-solid fa-check" aria-hidden="true"/> Correto
                  </button>
                  <button type="button"
                    className={itemResults[item.id]==="needs_revision"?"activity-item-evaluation-choice is-selected is-review":"activity-item-evaluation-choice"}
                    aria-pressed={itemResults[item.id]==="needs_revision"}
                    onClick={()=>setItemResults(old=>toggleEvaluationResult(old,item.id,"needs_revision"))}>
                    <i className="fa-solid fa-pen" aria-hidden="true"/> Precisa revisar
                  </button>
                </div>
                <FormField label="Comentário desta questão" htmlFor={"item-feedback-"+item.id} optional>
                  <textarea id={"item-feedback-"+item.id} rows={2} value={itemComments[item.id]??""}
                    onChange={event=>setItemComments(old=>({...old,[item.id]:event.target.value}))}
                    maxLength={2000} placeholder="Explique o que precisa ser ajustado ou reforce o acerto."/>
                </FormField>
              </>
            )}
          </article>;
        })}
      </div>
      {selectedEvaluation?(
        <div className="student-feedback">
          <strong>Correção publicada</strong>
          <span className={selectedEvaluation.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"}>
            {selectedEvaluation.result==="correct"?"Todas as questões corretas":"Há questões para revisar"}
          </span>
          {selectedEvaluation.feedback?<p>{selectedEvaluation.feedback}</p>:null}
          <small>Publicado em {new Date(selectedEvaluation.published_at??selectedEvaluation.created_at).toLocaleString("pt-BR")}</small>
        </div>
      ):(
        <form className="evaluation-form" onSubmit={publish}>
          <FormField label="Observação geral para o aluno" htmlFor="evaluation-feedback" optional>
            <textarea id="evaluation-feedback" rows={3} value={feedback} onChange={event=>setFeedback(event.target.value)}
              maxLength={2000} placeholder="Uma orientação geral para complementar os comentários de cada questão."/>
          </FormField>
          <div className="evaluation-form__progress">
            {Object.keys(itemResults).filter(id=>itemResults[id]).length} de {(selectedActivity?.activity_items??[]).filter(item=>
              !(selected.attempt_number>1&&!Object.prototype.hasOwnProperty.call(currentResponseAnswers,item.id)&&previousItemFeedbackById.get(item.id)?.result==="correct")
            ).length} questões corrigidas
          </div>
          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={()=>setSelected(null)}>Fechar</Button>
            <Button type="submit" isLoading={saving} loadingLabel="Enviando..." disabled={(selectedActivity?.activity_items??[]).some(item=>
              !(selected.attempt_number>1&&!Object.prototype.hasOwnProperty.call(currentResponseAnswers,item.id)&&previousItemFeedbackById.get(item.id)?.result==="correct")
              && !itemResults[item.id]
            )}>Enviar correção</Button>
          </div>
        </form>
      )}
    </Modal>:null}
  </section>;
}
