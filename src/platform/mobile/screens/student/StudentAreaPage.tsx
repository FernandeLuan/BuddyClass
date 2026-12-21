import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getStudentActivityContentData, getStudentCalendarSessions, getStudentDashboardContext, getStudentLearningData } from "../../../../features/students/learning";
import type {
  StudentLearningActivity as Activity,
  StudentLearningData as LearningData,
  StudentAttendanceStreak,
  StudentDashboardContextData,
} from "../../../../features/students/learning";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { MonthCalendar, localDateKey, type CalendarSession } from "../../../../components/ui/MonthCalendar";
import { useLanguage } from "../../../../i18n/LanguageProvider";
import { Modal } from "../../../../components/ui/Modal";
import type { StudentPage } from "../../../../app/types";
import { Button } from "../../../../components/ui/Button";
import { BuddyMascot } from "../../../../components/mascot/BuddyMascot";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery, invalidateCachedQueries } from "../../../../lib/queryCache";
import { getCompletedActivityIds } from "../../../../features/shared/domain";
import { markActivityFeedbackNotificationsRead } from "../../../../features/notifications/data";

const StudentFinancePage = lazy(() =>
  import("./StudentFinancePage").then(module => ({ default: module.StudentFinancePage })),
);
const StudentActivity = lazy(() =>
  import("./components/StudentActivity").then(module => ({ default: module.StudentActivity })),
);

const STUDENT_CALENDAR_START = new Date(2026, 11, 1);
const STUDENT_CALENDAR_END_EXCLUSIVE = new Date(2028, 0, 1);

function clampStudentCalendarDate(date: Date): Date {
  return new Date(Math.min(
    Math.max(date.getTime(), STUDENT_CALENDAR_START.getTime()),
    STUDENT_CALENDAR_END_EXCLUSIVE.getTime() - 1,
  ));
}

function isStudentCalendarMonthAllowed(date: Date): boolean {
  const monthOrdinal = date.getFullYear() * 12 + date.getMonth();
  const minOrdinal = STUDENT_CALENDAR_START.getFullYear() * 12 + STUDENT_CALENDAR_START.getMonth();
  const maxOrdinal = 2027 * 12 + 11;
  return monthOrdinal >= minOrdinal && monthOrdinal <= maxOrdinal;
}

type StudentActivityFocusCategory = "available" | "pending" | "feedback";
type StudentModuleFilter = "all" | "in-progress" | "blocked";
type StudentActivityFocus = { category: StudentActivityFocusCategory; requestId: number };
type StudentHomePageProps={fullName:string;userId:string;section:StudentPage;focusEvaluationId:string|null;focusActivityId:string|null;focusActivityCategory:StudentActivityFocus|null;onNavigateToActivityCategory:(category:StudentActivityFocusCategory)=>void};

export function StudentAreaPage({fullName,userId,section,focusEvaluationId,focusActivityId,focusActivityCategory,onNavigateToActivityCategory}:StudentHomePageProps){
  const { t, language } = useLanguage();
  const locale = language === "en" ? "en-US" : "pt-BR";
  // Home and Activities use a lightweight aggregate for dashboard context and the personal material link.
  // Full activity content remains deferred until Activities is opened.
  const isDashboardDemo = new URLSearchParams(window.location.search).get("demo-home") === "1";
  const {
    data: dashboardContext,
    isLoading: contextLoading,
    error: contextError,
    refetch: refetchDashboardContext,
  } = useCachedQuery<StudentDashboardContextData>(
    "student:dashboard-context:" + userId,
    getStudentDashboardContext,
    60000,
    !isDashboardDemo && (section === "Início" || section === "Atividades"),
  );
  const {
    data: learningData,
    isLoading: learningLoading,
    error: learningError,
    refetch,
  } = useCachedQuery<LearningData>(
    "student:learning:" + userId,
    () => getStudentLearningData(userId),
    30000,
    section === "Atividades",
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

  const [moduleFilter,setModuleFilter]=useState<StudentModuleFilter>("all");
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
  const moduleCourseNames=useMemo(()=>{
    if(!data)return [];
    const names=moduleGroups.map(group=>{
      const classId=data.enrollments.find(enrollment=>enrollment.id===group.enrollmentId)?.class_id;
      return dashboardContext?.classes.find(classItem=>classItem.class_id===classId)?.class_name?.trim();
    }).filter((name):name is string=>Boolean(name));
    return [...new Set(names)];
  },[data?.enrollments,moduleGroups,dashboardContext?.classes]);
  const filteredModuleGroups=useMemo(()=>moduleGroups.filter(group=>{
    const releasedCount=group.previewItems.filter(item=>item.is_released).length;
    const blocked=releasedCount===0;
    const completed=group.totalCount>0&&group.completedCount>=group.totalCount;
    if(moduleFilter==="blocked")return blocked;
    if(moduleFilter==="in-progress")return !blocked&&!completed;
    return true;
  }),[moduleGroups,moduleFilter]);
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
      .then(()=>invalidateCachedQueries("student:dashboard-context:"+userId))
      .catch(()=>undefined);
  },[data,userId]);
  const selectedUnitActivity = selectedUnitGroup?.activities.find(activity => activity.id === selectedUnit?.activityId);
  function returnToModule() {
    setSelectedUnit(null);
  }

  const dashboardSummary = dashboardContext?.summary;
  const dashboardStats = {
    available: isDashboardDemo ? 2 : dashboardSummary?.available_activities ?? 0,
    pending: isDashboardDemo ? 1 : dashboardSummary?.pending_corrections ?? 0,
    feedback: isDashboardDemo ? 1 : dashboardContext?.unreadFeedbackCount ?? 0,
    progress: isDashboardDemo
      ? 45
      : dashboardSummary?.total_activities
        ? Math.round((dashboardSummary.completed_activities / dashboardSummary.total_activities) * 100)
        : 0,
    completed: isDashboardDemo ? 9 : dashboardSummary?.completed_activities ?? 0,
    total: isDashboardDemo ? 20 : dashboardSummary?.total_activities ?? 0,
  };
  const showDashboardSkeleton = contextLoading && !isDashboardDemo;
  const firstName=fullName.trim().split(/\s+/)[0]||t("Aluno");
  const handledFocusId=useRef<string|null>(null);
  const handledActivityFocusId=useRef<string|null>(null);
  const handledFocusCategoryRequestId=useRef<number|null>(null);

  const enrolledClassIds=useMemo(
    ()=>Array.from(new Set((dashboardContext?.enrollments??[]).map(enrollment=>enrollment.class_id))).sort(),
    [dashboardContext?.enrollments],
  );
  const [calendarMonth,setCalendarMonth]=useState(()=>{
    const boundedToday=clampStudentCalendarDate(new Date());
    return new Date(boundedToday.getFullYear(),boundedToday.getMonth(),1);
  });
  const [selectedDate,setSelectedDate]=useState(()=>localDateKey(clampStudentCalendarDate(new Date())));
  const attendanceStreak = dashboardContext?.attendanceStreak;
  const attendanceStreakLoading = contextLoading;
  const attendanceStreakError = contextError;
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
  const recentAttendedSessions=(attendanceStreakDisplay?.recent_sessions??[]).filter(session=>session.status==="present").slice(0,2).reverse();
  const upcomingStreakSessions=useMemo(()=>{
    const now=Date.now();
    const lookAheadEnd=now+30*24*60*60*1000;
    return (dashboardContext?.classes??[])
      .flatMap(classItem=>(classItem.upcoming_sessions??[]).map(session=>({...session,class_name:classItem.class_name})))
      .filter(session=>{
        const startsAt=new Date(session.starts_at).getTime();
        return Number.isFinite(startsAt)&&startsAt>=now&&startsAt<=lookAheadEnd;
      })
      .sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
  },[dashboardContext?.classes]);
  const nextStreakSession=upcomingStreakSessions[0]??null;
  const complementaryMaterials=useMemo(
    ()=> (dashboardContext?.classes??[]).filter(classItem=>Boolean(classItem.materials_url)),
    [dashboardContext?.classes],
  );
  const lessonsCountDisplay=isDashboardDemo?4:attendanceStreak?.total_attended_count??0;
  const monthKey=calendarMonth.getFullYear()+"-"+String(calendarMonth.getMonth()+1).padStart(2,"0");
  const calendarQueryEnabled=section==="Início"&&!isDashboardDemo&&!contextLoading&&enrolledClassIds.length>0
    &&isStudentCalendarMonthAllowed(calendarMonth);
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
    return isStudentCalendarMonthAllowed(sessionDate)
      &&sessionDate.getFullYear()===calendarMonth.getFullYear()
      &&sessionDate.getMonth()===calendarMonth.getMonth();
  }),[dashboardSessionWindow,calendarMonth]);
  const nextSession=dashboardSessionWindow.find(session=>
    session.status==="scheduled"&&new Date(session.starts_at).getTime()>=Date.now(),
  )??null;
  const nextSessionClass=nextSession&&!isDashboardDemo
    ? dashboardContext?.classes.find(classRow=>classRow.class_id===nextSession.class_id)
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

  useLayoutEffect(()=>{
    if(section!=="Atividades"){
      setSelectedUnit(null);
    }
  },[section]);

  useEffect(()=>{
    if(section!=="Atividades"||!focusActivityCategory||!data||isLoading||error)return;
    if(handledFocusCategoryRequestId.current===focusActivityCategory.requestId)return;

    const candidates: Array<{
      group: typeof moduleGroups[number];
      activity: Activity;
      unitNumber: number;
      submittedAt: string;
      publishedAt: string;
      hasResponse: boolean;
      hasEvaluation: boolean;
      needsRevision: boolean;
    }> = [];

    for(const group of moduleGroups){
      for(const activity of group.activities){
        const preview=group.previewItems.find(item=>item.activity_id===activity.id&&item.is_released);
        if(!preview)continue;
        const attempts=data.responses
          .filter(response=>response.activity_id===activity.id&&response.enrollment_id===group.enrollmentId)
          .sort((a,b)=>b.attempt_number-a.attempt_number||b.submitted_at.localeCompare(a.submitted_at));
        const latestResponse=attempts[0];
        const latestEvaluation=latestResponse
          ? data.evaluations
              .filter(evaluation=>evaluation.response_id===latestResponse.id)
              .sort((a,b)=>b.published_at.localeCompare(a.published_at)||b.created_at.localeCompare(a.created_at))[0]
          : undefined;
        candidates.push({
          group,
          activity,
          unitNumber:preview.activity_position+((group.modulePosition-1)*15),
          submittedAt:latestResponse?.submitted_at??"",
          publishedAt:latestEvaluation?.published_at??"",
          hasResponse:Boolean(latestResponse),
          hasEvaluation:Boolean(latestEvaluation),
          needsRevision:latestEvaluation?.result==="needs_revision",
        });
      }
    }

    const matching=candidates.filter(candidate=>{
      if(focusActivityCategory.category==="available")return !candidate.hasResponse||candidate.needsRevision;
      if(focusActivityCategory.category==="pending")return candidate.hasResponse&&!candidate.hasEvaluation;
      return candidate.hasResponse&&candidate.hasEvaluation;
    });
    if(matching.length){
      const target=focusActivityCategory.category==="available"
        ? matching[0]
        : matching.sort((a,b)=>{
            const dateA=focusActivityCategory.category==="feedback"?a.publishedAt:a.submittedAt;
            const dateB=focusActivityCategory.category==="feedback"?b.publishedAt:b.submittedAt;
            return dateB.localeCompare(dateA);
          })[0];
      handledFocusCategoryRequestId.current=focusActivityCategory.requestId;
      openStudentActivity(target.group.key,target.activity.id,target.group.enrollmentId,target.unitNumber);
      return;
    }
    handledFocusCategoryRequestId.current=focusActivityCategory.requestId;
  },[section,focusActivityCategory,data,moduleGroups,isLoading,error,openStudentActivity]);

  function changeCalendarMonth(nextMonth:Date){
    if(!isStudentCalendarMonthAllowed(nextMonth))return;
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

          <section className="student-home-hero" aria-label={t("Resumo do aluno")} aria-busy={showDashboardSkeleton||undefined}>
            <div className="student-home-hero__top">
              <div className="student-home-hero__copy">
                <span className="student-home-hero__eyebrow">{t("Sua jornada")}</span>
                <h1>{t("Olá,")} {firstName}!</h1>
                <p>{isDashboardDemo?t("Nível Iniciante A1"):dashboardContext?.classes[0]?.class_name||t("Seu espaço de inglês")}</p>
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
                    : contextError&&!isDashboardDemo?"—":dashboardStats.progress+"%"}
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
                    {!contextError||isDashboardDemo ? (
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
              <button type="button" className="student-home-metric" aria-label={t("Abrir atividades disponíveis")} onClick={()=>onNavigateToActivityCategory("available")}>
                <span className="student-home-metric__icon student-home-metric__icon--blue" aria-hidden="true"><i className="fa-solid fa-pen-to-square"/></span>
                <span className="student-home-metric__copy">
                  <strong>{showDashboardSkeleton ? <span className="student-home-skeleton student-home-skeleton--metric" aria-hidden="true"/> : contextError?"—":dashboardStats.available}</strong>
                  <small>{t("Disponíveis")}</small>
                </span>
              </button>
              <button type="button" className="student-home-metric" aria-label={t("Abrir atividades aguardando correção")} onClick={()=>onNavigateToActivityCategory("pending")}>
                <span className="student-home-metric__icon student-home-metric__icon--violet" aria-hidden="true"><i className="fa-solid fa-hourglass-half"/></span>
                <span className="student-home-metric__copy">
                  <strong>{showDashboardSkeleton ? <span className="student-home-skeleton student-home-skeleton--metric" aria-hidden="true"/> : contextError?"—":dashboardStats.pending}</strong>
                  <small>{t("Em correção")}</small>
                </span>
              </button>
              <button type="button" className="student-home-metric student-home-metric--feedback" aria-label={t("Abrir devolutivas do professor")} onClick={()=>onNavigateToActivityCategory("feedback")}>
                <span className="student-home-metric__icon student-home-metric__icon--green" aria-hidden="true"><i className="fa-solid fa-circle-check"/></span>
                <span className="student-home-metric__copy">
                  <strong>{showDashboardSkeleton ? <span className="student-home-skeleton student-home-skeleton--metric" aria-hidden="true"/> : contextError&&!isDashboardDemo?"—":dashboardStats.feedback}</strong>
                  <small>{t("Devolutivas")}</small>
                </span>
              </button>
            </div>
            {contextError&&!isDashboardDemo ? (
              <div className="student-home-data-error" role="alert">
                <span>{t("Não foi possível carregar os dados da sua conta.")}</span>
                <button type="button" onClick={() => void refetchDashboardContext().catch(() => undefined)}>
                  {t("Tentar novamente")}
                </button>
              </div>
            ) : null}
          </section>

          {!contextLoading&&!contextError&&!dashboardContext?.enrollments.length&&!isDashboardDemo ? (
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
            {contextLoading ? (
              <div className="student-home-next-card student-home-next-card--loading" aria-label={t("Carregando próximas aulas")}>
                <span/><span/><span/>
              </div>
            ) : contextError&&!isDashboardDemo ? (
              <p className="inline-error" role="alert">{t("Não foi possível consultar seus próximos encontros. Tente novamente.")}</p>
            ) : calendarError&&calendarQueryEnabled ? (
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
                minMonth={STUDENT_CALENDAR_START}
                maxMonth={new Date(2027, 11, 1)}
                loading={contextLoading||calendarLoading||Boolean(contextError&&!isDashboardDemo)}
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
                <>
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
                      {nextStreakSession
                        ? <>{t("Participe em")} <strong>{new Date(nextStreakSession.starts_at).toLocaleDateString(locale,{weekday:"long",day:"2-digit",month:"short"})}</strong> {t("para manter o foguinho aceso.")}</>
                        : t("Confira sua agenda e participe da próxima aula para manter sua sequência.")}
                    </p>
                  </div>
                </div>
                <div className="student-home-streak__timeline">
                  <div className="student-home-streak__timeline-items student-home-streak__timeline-items--scrollable"
                    role="region" aria-label={t("Presenças concluídas e próximas aulas")} tabIndex={0}>
                    {recentAttendedSessions.map(session=>(
                      <span key={session.session_id}
                        className="student-home-streak__day is-attended"
                        title={session.class_name+" · "+new Date(session.starts_at).toLocaleDateString(locale)}>
                        <i className="fa-solid fa-fire" aria-hidden="true"/>
                        <small>{new Date(session.starts_at).toLocaleDateString(locale,{weekday:"short",day:"2-digit"})}</small>
                      </span>
                    ))}
                    {upcomingStreakSessions.length ? (
                      upcomingStreakSessions.map(session=>(
                        <span key={session.id} className="student-home-streak__day is-upcoming"
                          title={session.class_name+" · "+new Date(session.starts_at).toLocaleDateString(locale)}>
                          <i className="fa-regular fa-calendar" aria-hidden="true"/>
                          <small>{new Date(session.starts_at).toLocaleDateString(locale,{weekday:"short",day:"2-digit"})}</small>
                        </span>
                      ))
                    ) : !recentAttendedSessions.length ? (
                      <p className="student-home-streak__empty">{t("Nenhuma próxima aula agendada.")}</p>
                    ) : null}
                  </div>
                </div>
                {attendanceStreakDisplay?.best_streak ? (
                  <small className="student-home-streak__best">
                    <i className="fa-solid fa-award" aria-hidden="true"/>
                    {t("Melhor sequência")}: {attendanceStreakDisplay.best_streak} {t(attendanceStreakDisplay.best_streak===1?"aula":"aulas")}
                  </small>
                ) : null}
                </>
              )}
            </section>
          ) : null}
        </>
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
              <>
                <div className="student-activity-filters" role="group" aria-label={t("Filtrar módulos")}>
                  {([
                    ["all","Todos"],
                    ["in-progress","Em andamento"],
                    ["blocked","Bloqueados"],
                  ] as const).map(([filter,label])=>(
                    <button type="button" key={filter}
                      className={moduleFilter===filter?"is-active":""}
                      aria-pressed={moduleFilter===filter}
                      onClick={()=>setModuleFilter(filter)}>
                      {t(label)}
                    </button>
                  ))}
                </div>
                <div className="student-activity-course-heading">
                  <h2>{t("MÓDULOS DO CURSO")}</h2>
                  <div className="student-activity-course-heading__courses">
                    {(moduleCourseNames.length?moduleCourseNames:[t("Curso de inglês")]).map(courseName=>(
                      <span className="student-activity-course-pill" key={courseName}>
                        <span aria-hidden="true">🇬🇧</span>
                        {courseName}
                      </span>
                    ))}
                  </div>
                </div>
              {filteredModuleGroups.map(group=>{
                const progress=group.totalCount?Math.round(group.completedCount/group.totalCount*100):0;
                const releasedCount=group.previewItems.filter(item=>item.is_released).length;
                const isBlocked=releasedCount===0;
                const isCompleted=group.totalCount>0&&group.completedCount>=group.totalCount;
                const moduleStatus=isBlocked?"Bloqueado":isCompleted?"Concluído":"Em andamento";
                const moduleStatusClass=isBlocked?"is-blocked":isCompleted?"is-completed":"is-in-progress";
                const firstLockedIndex=group.previewItems.findIndex(item=>!item.is_released);
                const expanded=expandedModuleKeys.includes(group.key);
                const hasExpandableLockedUnits=firstLockedIndex>=0&&group.previewItems.some((item,index)=>!item.is_released&&index>firstLockedIndex+2);
                const visiblePreviewItems=expanded
                  ? group.previewItems
                  : group.previewItems.filter((item,index)=>item.is_released||firstLockedIndex<0||index<=firstLockedIndex+2);
                const visiblePositions=new Set(visiblePreviewItems.map(item=>item.activity_position));
                const hiddenLockedCount=group.previewItems.filter(item=>!item.is_released&&!visiblePositions.has(item.activity_position)).length;
                return (
                  <details className={"student-module-card"+(isBlocked?" student-module-card--blocked":"")} key={group.key}>
                    <summary className="student-module-card__summary">
                      <span className={"student-module-card__icon"+(isBlocked?" student-module-card__icon--blocked":"")} aria-hidden="true">
                        <i className={"fa-solid "+(isBlocked?"fa-lock":"fa-book-open")}/>
                      </span>
                      <span className="student-module-card__identity">
                        <span className="student-module-card__title-row">
                          <strong>{group.moduleTitle}</strong>
                          <span className={"student-module-card__status "+moduleStatusClass}>{t(moduleStatus)}</span>
                        </span>
                        <span className="student-module-card__meta">
                          <small>{releasedCount} {t("liberadas")}</small>
                          <small>{group.completedCount} {t("concluídas")}</small>
                        </span>
                      </span>
                      <span className="student-module-card__progress-copy">
                        <strong>{progress}%</strong>
                      </span>
                      <span className="student-module-card__progress" role="progressbar" aria-label={t("Progresso de")+" "+group.moduleTitle}
                        aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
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
                                <Suspense fallback={<ListSkeleton rows={1}/>}>
                                  <StudentActivity activity={activity}
                                    unitNumber={unitNumber} completedCompact
                                    enrollmentId={group.enrollmentId} items={data.items.filter(item=>item.activity_id===activity.id)}
                                    responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}
                                    onOpen={()=>openStudentActivity(group.key,activity.id,group.enrollmentId,unitNumber)}/>
                                </Suspense>
                              ) : released&&activity ? (
                                <Suspense fallback={<ListSkeleton rows={1}/>}>
                                  <StudentActivity activity={activity}
                                    unitNumber={unitNumber}
                                    enrollmentId={group.enrollmentId} items={data.items.filter(item=>item.activity_id===activity.id)}
                                    responses={data.responses} evaluations={data.evaluations} onSubmitted={()=>void refetch()}
                                    onOpen={()=>openStudentActivity(group.key,activity.id,group.enrollmentId,unitNumber)}/>
                                </Suspense>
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
              })}
              {filteredModuleGroups.length===0 ? (
                <div className="student-module-filter-empty">
                  {moduleFilter==="blocked"?t("Nenhum módulo bloqueado."):t("Nenhum módulo em andamento.")}
                </div>
              ) : null}
              </>
            )
          }
          <section className="student-complementary-materials" aria-labelledby="student-complementary-title">
            <div className="student-lesson-materials-divider">
              <h2 id="student-complementary-title">{t("Materiais das aulas")}</h2>
              <span aria-hidden="true"/>
            </div>
            <details className="student-lesson-materials">
              <summary className="student-lesson-materials__summary">
                <span className="student-lesson-materials__summary-icon" aria-hidden="true">
                  <i className="fa-solid fa-folder-open"/>
                </span>
                <span className="student-lesson-materials__summary-copy">
                  <strong>{t("Pastas da turma")}</strong>
                  <small>{t("Materiais organizados por turma")}</small>
                </span>
                <span className="student-lesson-materials__summary-drive">
                  <i className="fa-brands fa-google-drive" aria-hidden="true"/>
                  {t("Drive")}
                </span>
                <i className="fa-solid fa-chevron-down student-lesson-materials__summary-chevron" aria-hidden="true"/>
              </summary>
              <div className="student-lesson-materials__content">
                <p>{t("Acesse livros, slides, PDFs, áudios e outros arquivos utilizados nas aulas desta turma.")}</p>
                {complementaryMaterials.map(material=>(
                  <article className="student-lesson-materials__item student-lesson-materials__item--class" key={material.class_id}>
                    <div className="student-lesson-materials__folder-row" title={material.class_name}>
                      <span className="student-lesson-materials__folder-icon" aria-hidden="true">
                        <i className="fa-solid fa-folder-open"/>
                      </span>
                      <span className="student-lesson-materials__copy">
                        <strong>{material.materials_title?.trim()||t("Pasta de materiais")}</strong>
                        <small>{t("Materiais das aulas · Acesso pelo Google Drive")}</small>
                      </span>
                    </div>
                    <a className="student-lesson-materials__button" href={material.materials_url??undefined}
                      target="_blank" rel="noopener noreferrer">
                      <i className="fa-brands fa-google-drive" aria-hidden="true"/>
                      {t("Abrir pasta no Google Drive")}
                      <i className="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"/>
                    </a>
                  </article>
                ))}
                {dashboardContext?.individualMaterialUrl ? (
                  <article className="student-class-material student-class-material--individual student-lesson-materials__individual">
                    <a className="student-class-material__link" href={dashboardContext.individualMaterialUrl}
                      target="_blank" rel="noopener noreferrer">
                      <span className="student-class-material__icon" aria-hidden="true"><i className="fa-brands fa-google-drive"/></span>
                      <span className="student-class-material__copy">
                        <strong>{t("Material individual")}</strong>
                        <small>{t("Conteúdo disponibilizado pelo professor apenas para você.")}</small>
                      </span>
                      <span className="student-class-material__action" aria-hidden="true"><i className="fa-solid fa-arrow-up-right-from-square"/></span>
                    </a>
                  </article>
                ) : null}
                {!contextLoading&&!dashboardContext?.individualMaterialUrl&&!complementaryMaterials.length ? (
                  <p className="student-complementary-materials__empty">{t("O professor ainda não disponibilizou materiais das aulas.")}</p>
                ) : null}
                {contextLoading&&!dashboardContext ? <ListSkeleton rows={1}/> : null}
              </div>
            </details>
          </section>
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
              <Suspense fallback={<ListSkeleton rows={2}/>}>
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
              </Suspense>
            </Modal>
          ) : null}
        </section>
      ) : (
        <Suspense fallback={<ListSkeleton rows={3}/>}>
          <StudentFinancePage userId={userId}/>
        </Suspense>
      )}
    </div>
  );
}
