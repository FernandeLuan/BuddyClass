import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { getStudentActivityContentData, getStudentAttendanceStreak, getStudentCalendarSessions, getStudentLearningData, submitStudentActivityResponse } from "../../../../features/students/learning";
import type {
  StudentLearningActivity as Activity,
  StudentLearningData as LearningData,
  StudentLearningEvaluation as Evaluation,
  StudentLearningItem as Item,
  StudentLearningResponse as Response,
  StudentAttendanceStreak,
} from "../../../../features/students/learning";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { StudentFinancePage } from "./StudentFinancePage";
import { MonthCalendar, localDateKey, type CalendarSession } from "../../../../components/ui/MonthCalendar";
import { useLanguage } from "../../../../i18n/LanguageProvider";
import { Modal } from "../../../../components/ui/Modal";
import type { StudentPage } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { BuddyMascot } from "../../../../components/mascot/BuddyMascot";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery, invalidateCachedQueries } from "../../../../lib/queryCache";
import { formatAnswerValue, getAvailableActivityIds, getCompletedActivityIds, getLatestActivitySubmissions, parseAnswerMap } from "../../../../features/shared/domain";
import { getUnreadActivityFeedbackCount, markActivityFeedbackNotificationsRead } from "../../../../features/notifications/data";

type StudentHomePageProps={fullName:string;userId:string;section:StudentPage;focusEvaluationId:string|null;focusActivityId:string|null;onNavigate:(page:StudentPage)=>void};

function resultLabel(result:string){return result==="correct"?"Correto":"Precisa revisar"}

function StudentActivity({ activity,unitNumber,enrollmentId,items,responses,evaluations,onSubmitted,onOpen,detailOnly=false,completedCompact=false}:{ 
  activity:Activity;unitNumber:number;enrollmentId:string;items:Item[];responses:Response[];evaluations:Evaluation[];onSubmitted:()=>void;onOpen:()=>void;detailOnly?:boolean;completedCompact?:boolean;
}){
  const { t, language } = useLanguage();
  const locale = language === "en" ? "en-US" : "pt-BR";
  const attempts=responses
    .filter(response=>response.activity_id===activity.id&&response.enrollment_id===enrollmentId)
    .sort((a,b)=>a.attempt_number-b.attempt_number);
  const last=attempts[attempts.length-1];
  const lastEvaluation=last?evaluations.find(evaluation=>evaluation.response_id===last.id):undefined;
  const unitMatch=activity.title.match(/^(Unit\s+\d+)\b/i);
  const unitLabel=unitMatch?.[1]??("Unit "+unitNumber);
  const activityDescriptor=activity.title.replace(/^Unit\s+\d+\s*[—–-]\s*/i,"").trim();
  const instructionPreview=activity.instructions.trim().split(/\r?\n/)[0]?.slice(0,100)??"";
  const activityStatus=t(completedCompact?"Concluída":lastEvaluation
    ? resultLabel(lastEvaluation.result)
    : last?"Aguardando correção":"Nova");
  const activityStatusClass=lastEvaluation
    ? lastEvaluation.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"
    : "status-pill";

  const currentAttempt=last?last.attempt_number+1:1;
  const currentAnswers=last?parseAnswerMap(last.response_text):{};
  function latestPreviousAnswer(itemId:string):unknown{
    for(let index=attempts.length-2;index>=0;index--){
      const attemptAnswers=parseAnswerMap(attempts[index].response_text);
      if(Object.prototype.hasOwnProperty.call(attemptAnswers,itemId))return attemptAnswers[itemId];
    }
    return undefined;
  }
  const feedbackByItem=new Map((lastEvaluation?.item_feedback??[]).map(feedback=>[feedback.activity_item_id,feedback]));
  const previousAttempt=attempts.length>1?attempts[attempts.length-2]:undefined;
  const previousEvaluation=previousAttempt
    ? evaluations.find(evaluation=>evaluation.response_id===previousAttempt.id)
    : undefined;
  const previousFeedbackByItem=new Map((previousEvaluation?.item_feedback??[]).map(feedback=>[feedback.activity_item_id,feedback]));
  const hasItemFeedback=Boolean(lastEvaluation?.item_feedback.length);
  const itemsToAnswer=!last?items:items.filter(item=>{
    if(Object.prototype.hasOwnProperty.call(currentAnswers,item.id)){
      return feedbackByItem.get(item.id)?.result==="needs_revision";
    }
    return previousFeedbackByItem.get(item.id)?.result!=="correct";
  });
  const canSubmit=items.length>0&&attempts.length<3&&(!last||Boolean(lastEvaluation)&&itemsToAnswer.length>0);
  const [answers,setAnswers]=useState<Record<string,string|Record<string,string>>>({});
  const [sending,setSending]=useState(false);
  const [error,setError]=useState("");

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!itemsToAnswer.length)return;
    const unanswered=itemsToAnswer.some(item=>{
      const value=answers[item.id];
      if(item.answer_type==="matching"){
        const mapping:Record<string,string>=value&&typeof value==="object"?value:{};
        return !(item.answer_options.left_items??[]).length
          || (item.answer_options.left_items??[]).some(left=>!mapping[left]?.trim());
      }
      return typeof value!=="string"||!value.trim();
    });
    if(unanswered){setError(t("Responda todos os itens que precisam de revisão antes de enviar."));return}
    const responseText=JSON.stringify(Object.fromEntries(itemsToAnswer.map(item=>[item.id,answers[item.id]])));
    if(responseText.length>12000){setError(t("As respostas ultrapassaram o limite permitido."));return}
    setSending(true);setError("");
    try{
      await submitStudentActivityResponse(enrollmentId,activity.id,responseText);
      setAnswers({});
      invalidateCachedQueries("home:dashboard:");
      invalidateCachedQueries("student:learning:");
      onSubmitted();
    }catch(cause){setError(describeSupabaseError(t("Envio da atividade"),cause,t))}
    finally{setSending(false)}
  }

  function renderAnswerControl(item:Item){
    const answer=answers[item.id];
    const answerId=`answer-${activity.id}-${item.id}`;
    const matchingAnswer:Record<string,string>=answer&&typeof answer==="object"?answer:{};
    if(item.answer_type==="multiple_choice"){
      return <div className="student-question__choices" role="radiogroup" aria-label={t("Alternativas da questão")}>
        {(item.answer_options.choices??[]).map(choice=><label className="student-question__choice" key={choice}>
          <input type="radio" name={answerId} value={choice} checked={answer===choice} onChange={()=>setAnswers(old=>({...old,[item.id]:choice}))} required/>
          <span>{choice}</span>
        </label>)}
      </div>;
    }
    if(item.answer_type==="matching"){
      return <div className="student-question__matching">
        {(item.answer_options.left_items??[]).map(left=><label className="student-question__match-row" key={left}>
          <span>{left}</span>
          <select aria-label={t("Correspondência para")+" "+left} value={matchingAnswer[left]??""}
            onChange={event=>setAnswers(old=>({...old,[item.id]:{...(typeof old[item.id]==="object"?old[item.id] as Record<string,string>:{}),[left]:event.target.value}}))} required>
            <option value="">{t("Selecione")}</option>
            {(item.answer_options.right_items??[]).map(option=><option key={option} value={option}>{option}</option>)}
          </select>
        </label>)}
      </div>;
    }
    if(item.answer_type==="fill_blank"){
      return <input id={answerId} className="student-question__short-answer"
        value={typeof answer==="string"?answer:""}
        onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))}
        maxLength={4000} required spellCheck placeholder={t("Complete a frase...")}/>;
    }
    return <textarea id={answerId} value={typeof answer==="string"?answer:""}
      onChange={event=>setAnswers(old=>({...old,[item.id]:event.target.value}))}
      maxLength={4000} required rows={3} spellCheck placeholder={t("Escreva sua resposta aqui...")}/>;
  }

  // The language provider keeps document.documentElement.lang in sync with the selected UI locale.
  const activityContent = (
<article id={`student-activity-${activity.id}-${enrollmentId}`} className="student-activity-card" tabIndex={-1}>
  <p>{activity.instructions}</p>
{activity.due_at?<small className="activity-deadline">{t("Prazo:")} {new Date(activity.due_at).toLocaleString(locale)}</small>:null}
{lastEvaluation?.feedback?<div className="student-feedback"><strong>{t("Orientação geral do professor")}</strong><p>{lastEvaluation.feedback}</p><small>{t("Enviado em")} {new Date(lastEvaluation.published_at).toLocaleString(locale)}</small></div>:null}
{last&&!lastEvaluation?<div className="student-waiting">{t("Sua resposta foi enviada. O professor ainda está corrigindo.")}</div>:null}

{hasItemFeedback?<section className="student-question-feedback-list" aria-label={t("Correção por questão")}>
  <div className="student-question-feedback-list__heading">
    <strong>{t("Correção das questões")}</strong>
    <small>{t("O professor indicou o resultado de cada item.")}</small>
  </div>
  {items.map((item,index)=>{
    const itemFeedback=feedbackByItem.get(item.id);
    if(!itemFeedback)return null;
    const answer=Object.prototype.hasOwnProperty.call(currentAnswers,item.id)?currentAnswers[item.id]:latestPreviousAnswer(item.id);
    return <article className="student-question-feedback" key={item.id}>
      <div className="student-question-feedback__top">
        <strong>{index+1}. {item.prompt}</strong>
        <span className={itemFeedback.result==="correct"?"status-pill status-pill--active":"status-pill status-pill--warning"}>
          {itemFeedback.result==="correct"?"Correto":"Precisa revisar"}
        </span>
      </div>
      {item.context?<small className="student-question__hint">{item.context}</small>:null}
      {answer!==undefined?<p><b>{t("Sua resposta:")}</b> {formatAnswerValue(answer)}</p>:null}
      {itemFeedback.feedback?<p className="student-question-feedback__comment">{itemFeedback.feedback}</p>:null}
    </article>;
  })}
</section>:null}

{attempts.length>=3&&lastEvaluation&&itemsToAnswer.length>0?<p className="student-waiting">{t("Você já utilizou as três tentativas desta atividade. Revise os comentários do professor.")}</p>:null}
{canSubmit?<form className="student-activity-form" onSubmit={submit}>
  <div className="student-attempt-label">
    {t("Tentativa")} {currentAttempt} {t("de")} 3
    {hasItemFeedback?<small> · {t("Somente as questões marcadas para revisão")}</small>:null}
  </div>
  {itemsToAnswer.map(item=>{
    const index=items.findIndex(candidate=>candidate.id===item.id);
    const previousFeedback=feedbackByItem.get(item.id);
    const previousAnswer=Object.prototype.hasOwnProperty.call(currentAnswers,item.id)?currentAnswers[item.id]:latestPreviousAnswer(item.id);
    return <div className="student-question" key={item.id}>
      <label className="student-question__prompt" htmlFor={item.answer_type==="matching"||item.answer_type==="multiple_choice"?undefined:`answer-${activity.id}-${item.id}`}>
        <span>{index+1}. </span>{item.prompt}
      </label>
      {item.context?<small className="student-question__hint">{item.context}</small>:null}
      {previousFeedback?.feedback?<div className="student-question-prior-note">
        <small>{t("Comentário do professor")}</small>
        <p>{previousFeedback.feedback}</p>
      </div>:null}
      {previousAnswer!==undefined?<p className="student-question__previous-answer"><b>{t("Resposta anterior:")}</b> {formatAnswerValue(previousAnswer)}</p>:null}
      {renderAnswerControl(item)}
    </div>;
  })}
  {error?<p className="inline-error" role="alert">{error}</p>:null}
  <Button type="submit" isLoading={sending} loadingLabel={t("Enviando...")} disabled={!itemsToAnswer.length}>{t("Enviar revisão")}</Button>
</form>:null}
{attempts.length>0?<details className="student-attempt-history"><summary>{t("Histórico de tentativas")} ({attempts.length})</summary>{attempts.map(attempt=><div key={attempt.id}><strong>{t("Tentativa")} {attempt.attempt_number}</strong><small>{new Date(attempt.submitted_at).toLocaleString(locale)}</small></div>)}</details>:null}
</article>
  );

  if(detailOnly) return activityContent;

  return (
    <button type="button" className={"student-activity-item__summary"+(completedCompact?" student-activity-item__summary--completed":"")} onClick={onOpen}
      aria-label={unitLabel+" — "+activityDescriptor+" — "+activityStatus}>
      <span className="student-activity-item__copy">
        <strong>{unitLabel} · {activityDescriptor}</strong>
        {completedCompact?<small>{t("Unidade concluída")}</small>:instructionPreview?<small className="student-activity-item__instruction">{instructionPreview}</small>:null}
      </span>
      <span className={activityStatusClass}>{activityStatus}</span>
      <i className="fa-solid fa-chevron-right student-activity-item__chevron" aria-hidden="true"/>
    </button>
  );
}

export function StudentAreaPage({fullName,userId,section,focusEvaluationId,focusActivityId,onNavigate}:StudentHomePageProps){
  const { t, language } = useLanguage();
  const locale = language === "en" ? "en-US" : "pt-BR";
  const {
    data: learningData,
    isLoading: learningLoading,
    error: learningError,
    refetch,
  } = useCachedQuery<LearningData>(
    "student:learning:" + userId,
    () => getStudentLearningData(userId),
    30000,
  );
  const activityIds = useMemo(
    () => [...new Set(learningData?.activities.map(activity => activity.id) ?? [])].sort(),
    [learningData?.activities],
  );
  const evaluationIds = useMemo(
    () => learningData?.evaluations.map(evaluation => evaluation.id) ?? [],
    [learningData?.evaluations],
  );
  const activityContentEnabled = section === "Atividades" && Boolean(learningData);
  const activityContentKey = "student:activity-content:" + userId + ":" +
    activityIds.join(",") + ":" + evaluationIds.join(",");
  const {
    data: activityContent,
    isLoading: activityContentLoading,
    error: activityContentError,
  } = useCachedQuery(
    activityContentKey,
    () => getStudentActivityContentData(activityIds, evaluationIds),
    60000,
    activityContentEnabled,
  );
  const data = useMemo<LearningData | undefined>(() => {
    if (!learningData) return undefined;
    const feedbackByEvaluation = activityContent?.itemFeedbackByEvaluation ?? {};
    return {
      ...learningData,
      items: activityContent?.items ?? [],
      evaluations: learningData.evaluations.map(evaluation => ({
        ...evaluation,
        item_feedback: feedbackByEvaluation[evaluation.id] ?? [],
      })),
    };
  }, [learningData, activityContent]);
  const isLoading = learningLoading || (section === "Atividades" && activityContentLoading);
  const error = learningError ?? activityContentError;

  const {data:unreadFeedbackCount=0,isLoading:feedbackCountLoading,error:feedbackCountError}=useCachedQuery<number>(
    "student:unread-activity-feedback:"+userId,
    ()=>getUnreadActivityFeedbackCount(userId),
    60000,
  );
    const visibleActivities=useMemo(()=>data?.activities??[],[data?.activities]);
  const moduleGroups=useMemo(()=>{
    if(!data)return [];
    const groups=new Map<string,{
      key:string;moduleId:string;moduleTitle:string;modulePosition:number;enrollmentId:string;
      previewItems:LearningData["modulePreviews"];activities:Activity[];completedActivityIds:Set<string>;
    }>();
    for(const assignment of data.moduleAssignments){
      const enrollment=data.enrollments.find(item=>item.class_id===assignment.class_id);
      if(!enrollment)continue;
      const module=data.modules.find(item=>item.id===assignment.module_id);
      const key=enrollment.id+":"+assignment.module_id;
      if(groups.has(key))continue;
      const previewItems=data.modulePreviews
        .filter(item=>item.class_id===assignment.class_id&&item.module_id===assignment.module_id)
        .sort((a,b)=>a.activity_position-b.activity_position);
      const releasedIds=new Set(previewItems
        .filter(item=>item.is_released&&item.activity_id)
        .map(item=>item.activity_id as string));
      groups.set(key,{
        key,
        moduleId:assignment.module_id,
        moduleTitle:module?.title??t("Módulo"),
        modulePosition:module?.position??0,
        enrollmentId:enrollment.id,
        previewItems,
        activities:data.activities.filter(activity=>releasedIds.has(activity.id)),
        completedActivityIds:new Set<string>(),
      });
    }
    return [...groups.values()]
      .sort((a,b)=>a.modulePosition-b.modulePosition)
      .map(group=>{
        const completedActivityIds=new Set(getCompletedActivityIds(
          group.activities.map(activity=>activity.id),
          group.enrollmentId,
          data.responses,
          data.evaluations,
        ));
        return {
          ...group,
          completedActivityIds,
          completedCount:completedActivityIds.size,
          totalCount:group.previewItems.length,
        };
      });
  },[data,t]);
  const [selectedUnit, setSelectedUnit] = useState<{ moduleKey: string; activityId: string; enrollmentId: string; unitNumber: number } | null>(null);
  const [expandedModuleKeys,setExpandedModuleKeys]=useState<string[]>([]);
  const selectedUnitGroup = selectedUnit ? moduleGroups.find(group => group.key === selectedUnit.moduleKey) : undefined;
  const openStudentActivity=useCallback((moduleKey:string,activityId:string,enrollmentId:string,unitNumber:number)=>{
    setSelectedUnit({moduleKey,activityId,enrollmentId,unitNumber});
    if(!data)return;
    const responseIds=new Set(data.responses
      .filter(response=>response.activity_id===activityId&&response.enrollment_id===enrollmentId)
      .map(response=>response.id));
    const evaluationIds=data.evaluations
      .filter(evaluation=>responseIds.has(evaluation.response_id))
      .map(evaluation=>evaluation.id);
    if(!evaluationIds.length)return;
    void markActivityFeedbackNotificationsRead(evaluationIds,userId)
      .then(()=>invalidateCachedQueries("student:unread-activity-feedback:"+userId))
      .catch(()=>undefined);
  },[data,userId]);
  const selectedUnitActivity = selectedUnitGroup?.activities.find(activity => activity.id === selectedUnit?.activityId);
  function returnToModule() {
    setSelectedUnit(null);
  }

  const latestResponses=useMemo(
    ()=>getLatestActivitySubmissions(data?.responses??[]),
    [data?.responses],
  );
  const latestResponseIds=useMemo(()=>new Set(latestResponses.map(response=>response.id)),[latestResponses]);
  const publishedResponseIds=useMemo(
    ()=>new Set((data?.evaluations??[]).filter(evaluation=>latestResponseIds.has(evaluation.response_id)).map(evaluation=>evaluation.response_id)),
    [data?.evaluations,latestResponseIds],
  );
  const availableActivitiesCount=useMemo(()=>{
    if(!data)return 0;
    return moduleGroups.reduce((total,group)=>total+getAvailableActivityIds(
      group.activities.map(activity=>activity.id),
      group.enrollmentId,
      data.responses,
      data.evaluations,
    ).length,0);
  },[data,moduleGroups]);
  const pendingCorrections=latestResponses.filter(response=>!publishedResponseIds.has(response.id)).length;
  const totalActivityCount=moduleGroups.reduce((total,group)=>total+group.totalCount,0);
  const completedActivityCount=moduleGroups.reduce((total,group)=>total+group.completedCount,0);
  const courseProgress=totalActivityCount>0?Math.round((completedActivityCount/totalActivityCount)*100):0;
  // Explicit visual-preview mode: all sample values are local presentation only.
  // No demo activity, attendance, or evaluation is written to Supabase.
  const isDashboardDemo=new URLSearchParams(window.location.search).get("demo-home")==="1";
  const dashboardStats={
    available:isDashboardDemo?2:availableActivitiesCount,
    pending:isDashboardDemo?1:pendingCorrections,
    feedback:isDashboardDemo?1:unreadFeedbackCount,
    progress:isDashboardDemo?45:courseProgress,
    completed:isDashboardDemo?9:completedActivityCount,
    total:isDashboardDemo?20:totalActivityCount,
  };
  const showDashboardSkeleton=isLoading&&!isDashboardDemo;
  const firstName=fullName.trim().split(/\s+/)[0]||t("Aluno");
  const handledFocusId=useRef<string|null>(null);
  const handledActivityFocusId=useRef<string|null>(null);

  const enrolledClassIds=useMemo(
    ()=>Array.from(new Set((data?.enrollments??[]).map(enrollment=>enrollment.class_id))).sort(),
    [data?.enrollments],
  );
  const [calendarMonth,setCalendarMonth]=useState(()=>{
    const now=new Date();
    return new Date(now.getFullYear(),now.getMonth(),1);
  });
  const [selectedDate,setSelectedDate]=useState(()=>localDateKey(new Date()));
  const [expandedMaterialClassIds,setExpandedMaterialClassIds]=useState<string[]>([]);
  const attendanceStreakQueryEnabled=section==="Início"&&!isDashboardDemo&&enrolledClassIds.length>0;
  const {
    data:attendanceStreak,
    isLoading:attendanceStreakLoading,
    error:attendanceStreakError,
  }=useCachedQuery<StudentAttendanceStreak>(
    "student:attendance-streak:"+userId,
    getStudentAttendanceStreak,
    60_000,
    attendanceStreakQueryEnabled,
  );
  const demoAttendanceStreak:StudentAttendanceStreak={
    current_streak:4,
    best_streak:4,
    total_attended_count:4,
    last_attended_at:new Date().toISOString(),
    recent_sessions:Array.from({length:4},(_,index)=>({
      session_id:"demo-attendance-"+index,
      class_name:"Beginner A1",
      starts_at:new Date(Date.now()-(3-index)*7*24*60*60*1000).toISOString(),
      status:"present" as const,
    })),
  };
  const attendanceStreakDisplay=isDashboardDemo?demoAttendanceStreak:attendanceStreak??null;
  const lessonsCountDisplay=isDashboardDemo?4:attendanceStreak?.total_attended_count??0;
  const monthKey=calendarMonth.getFullYear()+"-"+String(calendarMonth.getMonth()+1).padStart(2,"0");
  const calendarQueryEnabled=section==="Início"&&!isDashboardDemo&&enrolledClassIds.length>0;
  const {
    data:calendarSessionWindow,
    isLoading:calendarLoading,
    error:calendarError,
  }=useCachedQuery<CalendarSession[]>(
    "student:calendar-window:"+userId+":"+monthKey+":"+enrolledClassIds.join(","),
    ()=>getStudentCalendarSessions(enrolledClassIds,calendarMonth),
    180_000,
    calendarQueryEnabled,
  );

  const demoUpcomingSessions=useMemo<CalendarSession[]>(()=>{
    if(!isDashboardDemo)return [];
    const today=new Date();
    today.setHours(12,0,0,0);
    const nextWeekday=(weekday:number)=>{
      const date=new Date(today);
      let offset=(weekday-today.getDay()+7)%7;
      if(offset===0)offset=7;
      date.setDate(today.getDate()+offset);
      date.setHours(19,30,0,0);
      return date;
    };
    return [
      {id:"demo-tuesday",class_id:"demo-class",starts_at:nextWeekday(2).toISOString(),duration_minutes:60,meet_url:null,status:"scheduled",class_name:"Beginner A1"},
      {id:"demo-thursday",class_id:"demo-class",starts_at:nextWeekday(4).toISOString(),duration_minutes:60,meet_url:null,status:"scheduled",class_name:"Beginner A1"},
    ];
  },[isDashboardDemo]);

  // The same bounded session window feeds both the calendar and next-lesson card.
  const dashboardSessionWindow=isDashboardDemo?demoUpcomingSessions:(calendarSessionWindow??[]);
  const calendarSessions=useMemo(()=>dashboardSessionWindow.filter(session=>{
    const sessionDate=new Date(session.starts_at);
    return sessionDate.getFullYear()===calendarMonth.getFullYear()&&sessionDate.getMonth()===calendarMonth.getMonth();
  }),[dashboardSessionWindow,calendarMonth]);
  const nextSession=dashboardSessionWindow.find(session=>
    session.status==="scheduled"&&new Date(session.starts_at).getTime()>=Date.now(),
  )??null;
  const nextSessionClass=nextSession&&!isDashboardDemo
    ? data?.classes.find(classRow=>classRow.class_id===nextSession.class_id)
    : undefined;

  const selectedSessions=calendarSessions.filter(session=>localDateKey(new Date(session.starts_at))===selectedDate);
  const [showAllSessions,setShowAllSessions]=useState(false);
  const visibleSessions=showAllSessions?selectedSessions:selectedSessions.slice(0,1);
  useEffect(()=>{
    setShowAllSessions(false);
  },[selectedDate,section]);
  const selectedDateLabel=new Date(selectedDate+"T12:00:00").toLocaleDateString(locale,{
    weekday:"long",day:"numeric",month:"long",
  });
  const calendarLoadError=calendarError?describeSupabaseError(t("Calendário de aulas"),calendarError,t):"";

  useEffect(()=>{
    if(section!=="Atividades"||!focusEvaluationId||!data||handledFocusId.current===focusEvaluationId)return;
    const evaluation=data.evaluations.find(item=>item.id===focusEvaluationId);
    const response=evaluation?data.responses.find(item=>item.id===evaluation.response_id):undefined;
    if(!response)return;
    const focusGroup=moduleGroups.find(group=>group.enrollmentId===response.enrollment_id&&group.activities.some(activity=>activity.id===response.activity_id));
    const preview=focusGroup?.previewItems.find(item=>item.activity_id===response.activity_id&&item.is_released);
    if(!focusGroup||!preview)return;
    handledFocusId.current=focusEvaluationId;

    openStudentActivity(
      focusGroup.key,
      response.activity_id,
      response.enrollment_id,
      preview.activity_position+((focusGroup.modulePosition-1)*15),
    );
  },[section,focusEvaluationId,data,moduleGroups,openStudentActivity]);

  useEffect(()=>{
    if(section!=="Atividades"||!focusActivityId||!data||handledActivityFocusId.current===focusActivityId)return;
    if(!visibleActivities.some(activity=>activity.id===focusActivityId))return;
    const focusGroup=moduleGroups.find(group=>group.activities.some(activity=>activity.id===focusActivityId));
    const preview=focusGroup?.previewItems.find(item=>item.activity_id===focusActivityId&&item.is_released);
    if(!focusGroup||!preview)return;
    handledActivityFocusId.current=focusActivityId;

    openStudentActivity(
      focusGroup.key,
      focusActivityId,
      focusGroup.enrollmentId,
      preview.activity_position+((focusGroup.modulePosition-1)*15),
    );
  },[section,focusActivityId,data,visibleActivities,moduleGroups,openStudentActivity]);

  useEffect(()=>{
    if(section!=="Atividades"){

      setSelectedUnit(null);
    }
  },[section]);

  function changeCalendarMonth(nextMonth:Date){
    setCalendarMonth(new Date(nextMonth.getFullYear(),nextMonth.getMonth(),1));
  }
  function formatTime(value:string){
    return new Date(value).toLocaleTimeString(locale,{hour:"2-digit",minute:"2-digit"});
  }

  return (
    <div className="page-stack student-learning">
      {section==="Início" ? (
        <>
          {isDashboardDemo ? (
            <div className="student-home-demo-note" role="status">
              <i className="fa-solid fa-flask" aria-hidden="true"/>
              {t("Prévia visual · dados fictícios, não salvos")}
            </div>
          ) : null}

          <section className="student-home-hero" aria-label={t("Resumo do aluno")} aria-busy={isLoading&&!isDashboardDemo||undefined}>
            <div className="student-home-hero__top">
              <div className="student-home-hero__copy">
                <span className="student-home-hero__eyebrow">{t("Sua jornada")}</span>
                <h1>{t("Olá,")} {firstName}!</h1>
                <p>{isDashboardDemo?t("Nível Iniciante A1"):data?.classes[0]?.class_name||t("Seu espaço de inglês")}</p>
              </div>
              {(isDashboardDemo||enrolledClassIds.length>0) ? (
                <span className="student-home-streak-pill" title={t("Aulas em que você participou")} aria-label={lessonsCountDisplay+" "+t(lessonsCountDisplay===1?"aula":"aulas")}>
                  <i className="fa-solid fa-fire" aria-hidden="true"/>
                  {attendanceStreakLoading&&!isDashboardDemo ? (
                    <span className="student-home-streak-pill__skeleton" aria-hidden="true"/>
                  ) : attendanceStreakError&&!isDashboardDemo ? "—" : lessonsCountDisplay}
                  {" "}{t(lessonsCountDisplay===1?"aula":"aulas")}
                </span>
              ) : null}
            </div>

            <div className="student-home-progress">
              <div className="student-home-progress__heading">
                <strong>{t("Progresso do curso")}</strong>
                <span>
                  {showDashboardSkeleton
                    ? <span className="student-home-skeleton student-home-skeleton--percentage" aria-hidden="true"/>
                    : error&&!isDashboardDemo?"—":dashboardStats.progress+"%"}
                </span>
              </div>
              <div className="student-home-progress__visual">
                {showDashboardSkeleton ? (
                  <span className="student-home-skeleton student-home-skeleton--progress" aria-hidden="true"/>
                ) : (
                  <>
                    <div className="student-home-progress__track">
                      <span style={{width:dashboardStats.progress+"%"}}/>
                    </div>
                    {!error||isDashboardDemo ? (
                      <span
                        className="student-home-progress__buddy"
                        style={{left:"clamp(24px, "+dashboardStats.progress+"%, calc(100% - 24px))"}}
                        aria-hidden="true"
                      >
                        <BuddyMascot size="small" decorative className="student-home-progress__buddy-mascot"/>
                      </span>
                    ) : null}
                  </>
                )}
              </div>
              {isDashboardDemo ? (
                <small>{dashboardStats.completed} / {dashboardStats.total} {t("atividades concluídas")}</small>
              ) : null}
            </div>

            <div className="student-home-metrics" aria-label={t("Resumo das atividades")}>
              <button type="button" className="student-home-metric" aria-label={t("Abrir atividades disponíveis")} onClick={()=>onNavigate("Atividades")}>
                <span className="student-home-metric__icon student-home-metric__icon--blue" aria-hidden="true"><i className="fa-solid fa-pen-to-square"/></span>
                <span className="student-home-metric__copy">
                  <strong>{showDashboardSkeleton ? <span className="student-home-skeleton student-home-skeleton--metric" aria-hidden="true"/> : error?"—":dashboardStats.available}</strong>
                  <small>{t("Disponíveis")}</small>
                </span>
              </button>
              <button type="button" className="student-home-metric" aria-label={t("Abrir atividades aguardando correção")} onClick={()=>onNavigate("Atividades")}>
                <span className="student-home-metric__icon student-home-metric__icon--violet" aria-hidden="true"><i className="fa-solid fa-hourglass-half"/></span>
                <span className="student-home-metric__copy">
                  <strong>{showDashboardSkeleton ? <span className="student-home-skeleton student-home-skeleton--metric" aria-hidden="true"/> : error?"—":dashboardStats.pending}</strong>
                  <small>{t("Em correção")}</small>
                </span>
              </button>
              <button type="button" className="student-home-metric student-home-metric--feedback" aria-label={t("Abrir devolutivas do professor")} onClick={()=>onNavigate("Atividades")}>
                <span className="student-home-metric__icon student-home-metric__icon--green" aria-hidden="true"><i className="fa-solid fa-circle-check"/></span>
                <span className="student-home-metric__copy">
                  <strong>{showDashboardSkeleton||feedbackCountLoading&&!isDashboardDemo ? <span className="student-home-skeleton student-home-skeleton--metric" aria-hidden="true"/> : feedbackCountError&&!isDashboardDemo?"—":dashboardStats.feedback}</strong>
                  <small>{t("Devolutivas")}</small>
                </span>
              </button>
            </div>
          </section>

          {!isLoading&&!error&&!data?.enrollments.length&&!isDashboardDemo ? (
            <div className="dashboard-card student-class-notice">
              <span className="student-class-notice__icon"><i className="fa-solid fa-user-clock" aria-hidden="true"/></span>
              <div>
                <strong>{t("Sua conta ainda não está vinculada a uma turma")}</strong>
                <p>{t("Quando o professor vincular sua conta, os encontros e as atividades liberadas aparecerão aqui.")}</p>
              </div>
            </div>
          ) : null}

          <section className="student-home-section" aria-labelledby="student-next-lesson-title">
            <div className="student-home-section__heading">
              <h2 id="student-next-lesson-title">{t("Próxima aula")}</h2>
            </div>
            {calendarError&&calendarQueryEnabled ? (
              <p className="inline-error" role="alert">{calendarLoadError}</p>
            ) : calendarLoading&&calendarQueryEnabled ? (
              <div className="student-home-next-card student-home-next-card--loading" aria-label={t("Carregando próximas aulas")}>
                <span/>
                <span/>
                <span/>
              </div>
            ) : nextSession ? (
              <article className="student-home-next-card">
                <div className="student-home-next-card__top">
                  <span className="student-home-live-pill">
                    <i className={"fa-solid "+(nextSession.meet_url||isDashboardDemo?"fa-video":"fa-calendar-day")} aria-hidden="true"/>
                    {nextSession.meet_url||isDashboardDemo?t("ONLINE · AO VIVO"):t("AULA AGENDADA")}
                  </span>
                  <span className="student-home-next-card__duration">{nextSession.duration_minutes} {t("min")}</span>
                </div>
                <p className="student-home-next-card__date">
                  {new Date(nextSession.starts_at).toLocaleDateString(locale,{weekday:"long",day:"numeric",month:"long"}).replace(/^./,letter=>letter.toLocaleUpperCase(locale))}
                  {" · "}{formatTime(nextSession.starts_at)}
                </p>
                <div className="student-home-next-card__actions">
                  {nextSession.meet_url ? (
                    <a className="student-home-action student-home-action--primary" href={nextSession.meet_url} target="_blank" rel="noreferrer">
                      <i className="fa-solid fa-video" aria-hidden="true"/>
                      {t("Entrar na aula")}
                    </a>
                  ) : isDashboardDemo ? (
                    <button type="button" className="student-home-action student-home-action--primary" disabled>
                      <i className="fa-solid fa-video" aria-hidden="true"/>{t("Entrar na aula")}
                    </button>
                  ) : null}
                  {nextSessionClass?.materials_url ? (
                    <a className="student-home-action student-home-action--secondary" href={nextSessionClass.materials_url} target="_blank" rel="noreferrer">
                      <i className="fa-solid fa-book-open" aria-hidden="true"/>
                      {t("Material de apoio")}
                    </a>
                  ) : isDashboardDemo ? (
                    <button type="button" className="student-home-action student-home-action--secondary" disabled>
                      <i className="fa-solid fa-book-open" aria-hidden="true"/>{t("Material de apoio")}
                    </button>
                  ) : null}
                </div>
              </article>
            ) : (
              <div className="student-home-next-empty">
                <span><i className="fa-regular fa-calendar" aria-hidden="true"/></span>
                <p>{t("Ainda não há encontros futuros agendados.")}</p>
              </div>
            )}
          </section>

          <section className="student-home-section student-home-full-calendar" id="student-calendar" aria-labelledby="student-calendar-title">
            <div className="student-home-section__heading">
              <h2 id="student-calendar-title">{t("Calendário de aulas")}</h2>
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
              {calendarLoadError ? <p className="inline-error" role="alert">{calendarLoadError}</p> : selectedSessions.length > 0 && !calendarLoading ? (
                <div className="home-calendar__day">
                  <div className="home-calendar__day-heading">
                    <strong>{selectedDateLabel.charAt(0).toLocaleUpperCase(locale)+selectedDateLabel.slice(1)}</strong>
                    <span>{selectedSessions.length} {t(selectedSessions.length===1?"aula":"aulas")}</span>
                  </div>
                  <div className="home-calendar__events-wrap">
                    <div className="home-calendar__events">
                      {visibleSessions.map(session=>(
                        <article className="home-calendar__event-card" key={session.id}>
                          <div className="home-calendar__event">
                            <span className="home-calendar__event-time">{formatTime(session.starts_at)}</span>
                            <span className="home-calendar__event-title">
                              <span className="home-calendar__event-name">{session.class_name}</span>
                              <span className="home-calendar__event-duration">{session.duration_minutes} {t("min")}</span>
                            </span>
                            {session.meet_url&&session.status==="scheduled" ? (
                              <a className="home-calendar__event-join" href={session.meet_url} target="_blank" rel="noreferrer" aria-label={t("Entrar na aula de")+" "+session.class_name}>
                                <i className="fa-solid fa-video" aria-hidden="true"/>
                                <span>{t("Entrar")}</span>
                              </a>
                            ) : <span aria-hidden="true"/>}
                          </div>
                          {session.status==="completed" ? <small className="home-calendar__completed">{t("Aula concluída")}</small>:null}
                        </article>
                      ))}
                    </div>
                    {selectedSessions.length>1?(
                      <button type="button" className="home-calendar__show-more"
                        aria-expanded={showAllSessions}
                        onClick={()=>setShowAllSessions(current=>!current)}>
                        {showAllSessions?t("Ver menos"):t("Ver mais (")+(selectedSessions.length-1)+")"}
                        <i className={"fa-solid "+(showAllSessions?"fa-chevron-up":"fa-chevron-down")} aria-hidden="true"/>
                      </button>
                    ):null}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {(enrolledClassIds.length>0||isDashboardDemo) ? (
            <section className="student-home-streak" aria-label={t("Sua ofensiva")}>
              <div className="student-home-streak__heading">
                <h2>{t("Sua ofensiva")}</h2>
                <span>
                  {attendanceStreakDisplay?.current_streak
                    ? t("Não deixe apagar!")
                    : t("Acenda sua chama")}
                  {" "}<i className="fa-solid fa-fire" aria-hidden="true"/>
                </span>
              </div>
              {attendanceStreakLoading&&!isDashboardDemo ? (
                <div className="student-home-streak__loading" aria-label={t("Carregando ofensiva")}>
                  <span className="student-home-skeleton student-home-skeleton--streak-title"/>
                  <span className="student-home-skeleton student-home-skeleton--streak-copy"/>
                  <span className="student-home-skeleton student-home-skeleton--streak-days"/>
                </div>
              ) : attendanceStreakError&&!isDashboardDemo ? (
                <p className="student-home-streak__message" role="alert">{t("Não foi possível carregar sua ofensiva agora.")}</p>
              ) : (
                <div className="student-home-streak__body">
                  <div className="student-home-streak__mascot-wrap" aria-hidden="true">
                    <BuddyMascot size="small" decorative className="student-home-streak__buddy"/>
                    <span className="student-home-streak__flame"><i className="fa-solid fa-fire"/></span>
                  </div>
                  <div className="student-home-streak__content">
                    <h3>
                      {attendanceStreakDisplay?.current_streak
                        ? attendanceStreakDisplay.current_streak+" "+t(attendanceStreakDisplay.current_streak===1?"aula seguida!":"aulas seguidas!")
                        : attendanceStreakDisplay?.recent_sessions.length
                          ? t("Sua ofensiva pode recomeçar na próxima aula.")
                          : t("Sua primeira presença começa sua ofensiva.")}
                      {attendanceStreakDisplay?.current_streak ? <i className="fa-solid fa-fire" aria-hidden="true"/> : null}
                    </h3>
                    <p>
                      {attendanceStreakDisplay?.current_streak
                        ? t("Participe da próxima aula para manter sua sequência.")
                        : t("Quando o professor registrar sua presença, sua ofensiva começa a contar.")}
                    </p>
                    {attendanceStreakDisplay?.recent_sessions.length ? (
                      <div className="student-home-streak__days" aria-label={t("Aulas recentes")}>
                        {[...attendanceStreakDisplay.recent_sessions].slice(0,5).reverse().map(session=>(
                          <span key={session.session_id}
                            className={session.status==="present"?"is-attended":"is-absent"}
                            title={session.class_name+" · "+new Date(session.starts_at).toLocaleDateString(locale)}>
                            <i className={"fa-solid "+(session.status==="present"?"fa-fire":"fa-xmark")} aria-hidden="true"/>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="student-home-streak__days" aria-hidden="true">
                        <span className="is-next"><i className="fa-regular fa-circle"/></span>
                        <span className="is-next"><i className="fa-regular fa-circle"/></span>
                        <span className="is-next"><i className="fa-regular fa-circle"/></span>
                      </div>
                    )}
                    {attendanceStreakDisplay?.best_streak ? (
                      <small className="student-home-streak__best">{t("Melhor sequência")}: {attendanceStreakDisplay.best_streak} {t(attendanceStreakDisplay.best_streak===1?"aula":"aulas")}</small>
                    ) : null}
                  </div>
                </div>
              )}
            </section>
          ) : null}
        </>
      ) : section==="Turma" ? (
        <section className="student-class-area">
          {isLoading ? <ListSkeleton rows={3}/> : error ? (
            <p className="inline-error" role="alert">{describeSupabaseError(t("Turmas"),error,t)}</p>
          ) : !data?.classes.length ? (
            <>
            <div className="student-empty-panel">
              <EmptyState icon="fa-chalkboard-user" title={t("Você ainda não está vinculado a uma turma")} description={t("Assim que o professor vincular sua conta, os alunos e materiais aparecerão aqui.")}/>
            </div>
            </>
          ) : (
            <>
            <div className="student-class-area__list">
              {data.classes.map(classRow=>{
                return (
                <article className="student-class-card" key={classRow.class_id}>
                  <header className="student-class-card__header">
                    <span className="student-class-card__icon" aria-hidden="true"><i className="fa-solid fa-chalkboard-user"/></span>
                    <div>
                      <h2>{classRow.class_name}</h2>
                      <p>{classRow.class_description||t("Sua turma de inglês no Buddy Class.")}</p>
                    </div>
                    <span className="status-pill status-pill--active">{t("Ativa")}</span>
                  </header>
                  <section className="student-class-card__section student-class-card__participants">
                    <div className="student-class-card__section-title">
                      <strong>{t("Alunos da turma")}</strong>
                      <span className="student-class-card__count">{classRow.classmates.length} {t(classRow.classmates.length === 1 ? "participante" : "participantes")}</span>
                    </div>
                    {classRow.classmates.length ? (
                      <div className="student-classmates">
                        {classRow.classmates.map((student,index)=>(
                          <div className="student-classmate" key={student.full_name+"-"+index}>
                            <span className="student-classmate__avatar" aria-hidden="true">{student.full_name.trim().charAt(0).toLocaleUpperCase(locale)||"A"}</span>
                            <strong>{student.full_name}</strong>
                            {student.is_self?<small>{t("Você")}</small>:null}
                          </div>
                        ))}
                      </div>
                    ) : <p className="student-class-card__empty">{t("Nenhum aluno listado.")}</p>}
                  </section>
                  {classRow.materials_url ? (
                    <section className="student-class-card__materials">
                      <button
                        type="button"
                        className="student-class-card__materials-toggle"
                        aria-expanded={expandedMaterialClassIds.includes(classRow.class_id)}
                        aria-controls={"class-materials-content-"+classRow.class_id}
                        onClick={()=>setExpandedMaterialClassIds(current=>
                          current.includes(classRow.class_id)
                            ? current.filter(id=>id!==classRow.class_id)
                            : [...current,classRow.class_id]
                        )}
                      >
                        <span className="student-class-card__materials-toggle-icon" aria-hidden="true">
                          <i className="fa-brands fa-google-drive"/>
                        </span>
                        <span className="student-class-card__materials-toggle-copy">
                          <strong>{t("Materiais das aulas")}</strong>
                          <small>{classRow.materials_title||t("Pasta de materiais")}</small>
                        </span>
                        <span className="student-class-card__materials-badge">{t("Google Drive")}</span>
                        <i className={"fa-solid "+(expandedMaterialClassIds.includes(classRow.class_id)?"fa-chevron-up":"fa-chevron-down")+" student-class-card__materials-chevron"} aria-hidden="true"/>
                      </button>
                      {expandedMaterialClassIds.includes(classRow.class_id) ? (
                        <div className="student-class-card__materials-content" id={"class-materials-content-"+classRow.class_id}>
                          <p>{t("Acesse livros, slides, PDFs, áudios e outros arquivos utilizados nas aulas desta turma.")}</p>
                          <div className="student-class-card__materials-link">
                            <span className="student-class-card__materials-folder"><i className="fa-regular fa-folder-open" aria-hidden="true"/></span>
                            <span className="student-class-card__materials-copy">
                              <strong>{classRow.materials_title||t("Pasta de materiais")}</strong>
                              <small>{t("Materiais das aulas · Acesso pelo Google Drive")}</small>
                            </span>
                          </div>
                          <a className="student-class-card__materials-button" href={classRow.materials_url} target="_blank" rel="noopener noreferrer">
                            <i className="fa-brands fa-google-drive" aria-hidden="true"/> {t("Abrir pasta no Google Drive")} <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"/>
                          </a>
                        </div>
                      ) : null}
                    </section>
                  ) : null}
                </article>
                );
              })}
            </div>
            </>
          )}
        </section>
      ) : section==="Atividades" ? (
        <section className="student-activity-list">
          {isLoading?<ListSkeleton rows={3}/>:error?<p className="inline-error" role="alert">{describeSupabaseError(t("Atividades"),error,t)}</p>:
            !data?.enrollments.length ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-user-clock" title={t("Sua conta ainda não está vinculada a uma turma")} description={t("O professor precisa vincular sua conta a uma turma. Depois disso, as atividades liberadas aparecerão aqui.")}/>
              </div>
            ) : moduleGroups.length===0 ? (
              <div className="student-empty-panel">
                <EmptyState icon="fa-layer-group" title={t("Nenhum módulo vinculado")} description={t("O professor ainda não vinculou módulos às suas turmas. Quando isso acontecer, o conteúdo e as prévias das atividades aparecerão aqui.")}/>
              </div>
            ) : (
              moduleGroups.map(group=>{
                const progress=group.totalCount?Math.round(group.completedCount/group.totalCount*100):0;
                const releasedCount=group.previewItems.filter(item=>item.is_released).length;
                const firstLockedIndex=group.previewItems.findIndex(item=>!item.is_released);
                const expanded=expandedModuleKeys.includes(group.key);
                const hasExpandableLockedUnits=firstLockedIndex>=0&&group.previewItems.some((item,index)=>!item.is_released&&index>firstLockedIndex+2);
                const visiblePreviewItems=expanded
                  ? group.previewItems
                  : group.previewItems.filter((item,index)=>item.is_released||firstLockedIndex<0||index<=firstLockedIndex+2);
                const visiblePositions=new Set(visiblePreviewItems.map(item=>item.activity_position));
                const hiddenLockedCount=group.previewItems.filter(item=>!item.is_released&&!visiblePositions.has(item.activity_position)).length;
                return (
                  <details className="student-module-card" key={group.key}>
                    <summary className="student-module-card__summary">
                      <span className="student-module-card__icon" aria-hidden="true"><i className="fa-solid fa-book-open"/></span>
                      <span className="student-module-card__identity">
                        <strong>{group.moduleTitle}</strong>
                        <small>{releasedCount} {t("de")} {group.totalCount} {t("atividades liberadas")}</small>
                      </span>
                      <span className="student-module-card__progress-copy">
                        <strong>{group.completedCount} {t("de")} {group.totalCount}</strong>
                        <small>{t("Concluídas")}</small>
                      </span>
                      <span className="student-module-card__progress" role="progressbar" aria-label={t("Progresso de")+" "+group.moduleTitle}
                        aria-valuemin={0} aria-valuemax={group.totalCount} aria-valuenow={group.completedCount}>
                        <span style={{width:progress+"%"}}/>
                      </span>
                      <i className="fa-solid fa-chevron-down student-module-card__chevron" aria-hidden="true"/>
                    </summary>
                    <div className="student-module-card__activities student-module-timeline">
                      {group.previewItems.length===0 ? <div className="student-module-empty">{t("Ainda não há atividades cadastradas neste módulo.")}</div> : null}
                      {visiblePreviewItems.map(preview=>{
                        const activity=preview.activity_id
                          ? group.activities.find(item=>item.id===preview.activity_id)
                          : undefined;
                        const completed=Boolean(activity&&group.completedActivityIds.has(activity.id));
                        const released=Boolean(activity&&preview.is_released&&!completed);
                        const unitNumber=preview.activity_position+((group.modulePosition-1)*15);
                        const nextLocked=!preview.is_released&&firstLockedIndex>=0&&preview.activity_position===group.previewItems[firstLockedIndex]?.activity_position;
                        return (
                          <div className={"student-module-step "+(completed?"student-module-step--completed":released?"student-module-step--released":nextLocked?"student-module-step--next":"student-module-step--compact")}
                            key={group.key+"-step-"+preview.activity_position}>
                            <span className="student-module-step__marker" aria-hidden="true">
                              <i className={"fa-solid "+(completed?"fa-check":released?"fa-book-open":"fa-lock")}/>
                            </span>
                            <div className="student-module-step__content">
                              {completed&&activity ? (
                                <StudentActivity activity={activity}
                                  unitNumber={unitNumber} completedCompact
                                  enrollmentId={group.enrollmentId} items={data.items.filter(item=>item.activity_id===activity.id)}
                                  responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}
                                  onOpen={()=>openStudentActivity(group.key,activity.id,group.enrollmentId,unitNumber)}/>
                              ) : released&&activity ? (
                                <StudentActivity activity={activity}
                                  unitNumber={unitNumber}
                                  enrollmentId={group.enrollmentId} items={data.items.filter(item=>item.activity_id===activity.id)}
                                  responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}
                                  onOpen={()=>openStudentActivity(group.key,activity.id,group.enrollmentId,unitNumber)}/>
                              ) : (
                                <article className={"student-activity-preview student-activity-preview--locked "+(nextLocked?"student-activity-preview--next":"student-activity-preview--compact")}
                                  aria-disabled="true">
                                  <span className="student-activity-preview__copy">
                                    <strong>{t("Unit")} {unitNumber}</strong>
                                    <small>{nextLocked?t("Próxima unidade · liberação após a aula"):t("Ainda não liberada")}</small>
                                  </span>
                                </article>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {hasExpandableLockedUnits ? (
                      <div className="student-module-more">
                        {!expanded ? (
                          <>
                            <div className="student-module-more__heading">
                              <i className="fa-solid fa-lock" aria-hidden="true"/>
                              <strong>+{hiddenLockedCount} {t("unidades bloqueadas")}</strong>
                            </div>
                            <p>{t("As próximas unidades serão liberadas pelo professor após cada encontro.")}</p>
                          </>
                        ) : null}
                        <button type="button" className="student-module-more__toggle"
                          aria-expanded={expanded}
                          onClick={()=>setExpandedModuleKeys(current=>expanded
                            ? current.filter(key=>key!==group.key)
                            : [...current,group.key])}>
                          {expanded?t("Ver menos"):t("Ver todos os temas")}
                          <i className={"fa-solid "+(expanded?"fa-chevron-up":"fa-chevron-down")} aria-hidden="true"/>
                        </button>
                      </div>
                    ) : null}
                  </details>
                );
              })
            )
          }
          {selectedUnit&&selectedUnitGroup&&selectedUnitActivity&&data ? (
            <Modal
              title={t("Unit")+" "+selectedUnit.unitNumber}
              description={selectedUnitActivity.title.replace(/^Unit\s+\d+\s*[—–-]\s*/i,"").trim()||t("Atividade da unidade")}
              eyebrow={t("ATIVIDADE")}
              icon="fa-book-open"
              className="student-unit-modal"
              onClose={returnToModule}
              footer={<Button type="button" variant="secondary" onClick={returnToModule}><i className="fa-solid fa-arrow-left" aria-hidden="true"/> {t("Voltar ao módulo")}</Button>}
            >
              <StudentActivity
                activity={selectedUnitActivity}
                unitNumber={selectedUnit.unitNumber}
                enrollmentId={selectedUnit.enrollmentId}
                items={data.items.filter(item=>item.activity_id===selectedUnitActivity.id)}
                responses={data.responses}
                evaluations={data.evaluations}
                onSubmitted={()=>void refetch()}
                onOpen={()=>undefined}
                detailOnly
              />
            </Modal>
          ) : null}
        </section>
      ) : (
        <StudentFinancePage userId={userId}/>
      )}
    </div>
  );
}
