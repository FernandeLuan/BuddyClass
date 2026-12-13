import { useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { invalidateCachedQueries, useCachedQuery } from "../../../../lib/queryCache";

type UnitVersion = { id: string; unit_id: string; version_number: number; unit: { title: string }[] | null };
type ClassOption = { id: string; name: string };
type Activity = { id: string; title: string; instructions: string; activity_type: string; unit_version_id: string; expected_answer: unknown };
type ResponseRow = {
  id: string; activity_id: string; response_text: string; attempt_number: number; submitted_at: string;
  activity: { title: string; instructions: string; expected_answer: unknown }[] | null;
  enrollment: { student_id: string }[] | null;
  evaluation_attempts: { id: string; result: string; feedback: string; evaluator: string; created_at: string }[] | null;
};
type Student = { id: string; full_name: string };

export function ActivitiesPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { data, isLoading, error, refetch } = useCachedQuery<{
    versions: UnitVersion[]; classes: ClassOption[]; activities: Activity[];
    responses: ResponseRow[]; students: Student[];
  }>("admin:activities:" + refreshKey, async () => {
    if (!supabase) throw new Error("Supabase não configurado.");
    const [versions, classes, activities, responses] = await Promise.all([
      supabase.from("unit_versions").select("id,unit_id,version_number,unit:units(title)").order("published_at", { ascending: false }),
      supabase.from("classes").select("id,name").order("name"),
      supabase.from("activities").select("id,title,instructions,activity_type,unit_version_id,expected_answer").order("position"),
      supabase.from("student_responses").select("id,activity_id,response_text,attempt_number,submitted_at,activity:activities(title,instructions,expected_answer),enrollment:enrollments(student_id),evaluation_attempts(id,result,feedback,evaluator,created_at)").order("submitted_at", { ascending: false }).limit(100),
    ]);
    for (const item of [versions, classes, activities, responses]) if (item.error) throw item.error;
    const ids = [...new Set((responses.data ?? []).flatMap((r: any) => (r.enrollment ?? []).map((e: any) => e.student_id)))];
    const profiles = ids.length ? await supabase.from("profiles").select("id,full_name").in("id", ids) : { data: [], error: null };
    if (profiles.error) throw profiles.error;
    return {
      versions: (versions.data ?? []) as unknown as UnitVersion[],
      classes: (classes.data ?? []) as ClassOption[],
      activities: (activities.data ?? []) as Activity[],
      responses: (responses.data ?? []) as unknown as ResponseRow[],
      students: (profiles.data ?? []) as Student[],
    };
  }, 30000);

  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [versionId, setVersionId] = useState("");
  const [classId, setClassId] = useState("");
  const [activityType, setActivityType] = useState("translation");
  const [expectedAnswer, setExpectedAnswer] = useState("");
  const [contentItems, setContentItems] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<ResponseRow | null>(null);
  const [result, setResult] = useState("review");
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [notice, setNotice] = useState("");

  const students = useMemo(() => new Map((data?.students ?? []).map(s => [s.id, s.full_name])), [data?.students]);
  const pending = (data?.responses ?? []).filter(r => !r.evaluation_attempts?.length);
  const studentName = (r: ResponseRow) => students.get(r.enrollment?.[0]?.student_id ?? "") ?? "Aluno";

  async function createActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !versionId || !classId) return;
    setCreating(true); setNotice("");
    try {
      const version = data?.versions.find(v => v.id === versionId);
      if (!version) throw new Error("Selecione uma unidade válida.");
      const expected = expectedAnswer.trim() ? { answer: expectedAnswer.trim() } : {};
      const { error: insertError } = await supabase.from("activities").insert({
        unit_version_id: versionId, title: title.trim(), instructions: instructions.trim(),
        activity_type: activityType, expected_answer: expected,
        content: { items: contentItems.split("\\n").map(item => item.trim()).filter(Boolean) }, position: 1, active: true,
      });
      if (insertError) throw insertError;
      const { error: releaseError } = await supabase.from("unit_releases").upsert({
        class_id: classId, unit_id: version.unit_id,
      }, { onConflict: "class_id,unit_id" });
      if (releaseError) throw releaseError;
      setTitle(""); setInstructions(""); setExpectedAnswer(""); setContentItems("");
      invalidateCachedQueries("home:dashboard:");
      invalidateCachedQueries("student:learning:");
      setRefreshKey(k => k + 1); await refetch();
      setNotice("Atividade criada e unidade liberada para a turma.");
    } catch (e) { setNotice(describeSupabaseError("Criação da atividade", e)); }
    finally { setCreating(false); }
  }

  async function suggestWithAI() {
    if (!supabase || !selected) return;
    setAiLoading(true); setNotice("");
    try {
      const activity = selected.activity?.[0];
      const { data: suggestion, error: fnError } = await supabase.functions.invoke("suggest-evaluation", {
        body: {
          activityTitle: activity?.title ?? "Atividade",
          instructions: activity?.instructions ?? "",
          expectedAnswer: activity?.expected_answer ?? {},
          response: selected.response_text,
        },
      });
      if (fnError) throw fnError;
      if (suggestion?.error) throw new Error(suggestion.message ?? suggestion.error);
      setResult(suggestion.result);
      setFeedback(suggestion.feedback + "\n\nCorreção sugerida: " + suggestion.suggestedCorrection);
      setNotice("Sugestão da IA carregada. Revise antes de enviar ao aluno.");
    } catch (e) { setNotice(describeSupabaseError("Sugestão da IA", e)); }
    finally { setAiLoading(false); }
  }

  async function publishEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !selected || !feedback.trim()) return;
    setSaving(true); setNotice("");
    try {
      const { error: insertError } = await supabase.from("evaluation_attempts").insert({
        response_id: selected.id, result, feedback: feedback.trim(), evaluator: "teacher",
      });
      if (insertError) throw insertError;
      setSelected(null); setFeedback("");
      setRefreshKey(k => k + 1); await refetch();
      setNotice("Correção enviada. O aluno receberá uma notificação automaticamente.");
    } catch (e) { setNotice(describeSupabaseError("Envio da correção", e)); }
    finally { setSaving(false); }
  }

  return <section className="feature-page">
    <PageTitle title="Atividades" count={pending.length} countLabel="para corrigir" />
    {notice ? <p className="inline-error" role="status">{notice}</p> : null}
    <div className="classes-layout">
      <form className="feature-panel form-panel" onSubmit={createActivity}>
        <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-file-circle-plus" /></span><div><h2>Nova atividade</h2></div></div>
        <label htmlFor="activity-title">Título</label>
        <input id="activity-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={140} required />
        <label htmlFor="activity-instructions">Instruções para o aluno</label>
        <textarea id="activity-instructions" rows={4} value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={6000} required placeholder="Explique o que o aluno deve fazer." />
        <label htmlFor="activity-type">Tipo</label>
        <select id="activity-type" value={activityType} onChange={e=>setActivityType(e.target.value)}>
          <option value="word_bank">Banco de palavras</option><option value="translation">Tradução</option><option value="sentence_building">Construção de frases</option><option value="question_answer">Perguntas e respostas</option><option value="listening">Listening</option><option value="conversation">Conversação</option><option value="review">Revisão</option>
        </select>
        <label htmlFor="activity-items">Itens para resposta individual (um por linha)</label>
        <textarea id="activity-items" rows={4} value={contentItems} onChange={e=>setContentItems(e.target.value)} placeholder="Ex.:\nbook\nwindow\nI study English."/>
        <label htmlFor="activity-answer">Resposta esperada / critérios (opcional)</label>
        <textarea id="activity-answer" rows={3} value={expectedAnswer} onChange={e=>setExpectedAnswer(e.target.value)} placeholder="Referência para correção da atividade." />
        <label htmlFor="activity-version">Unidade</label>
        <select id="activity-version" value={versionId} onChange={e=>setVersionId(e.target.value)} required>
          <option value="">Selecione a unidade</option>
          {(data?.versions ?? []).map(v=><option key={v.id} value={v.id}>{v.unit?.[0]?.title ?? "Unidade"} · v{v.version_number}</option>)}
        </select>
        <label htmlFor="activity-class">Liberar para turma</label>
        <select id="activity-class" value={classId} onChange={e=>setClassId(e.target.value)} required>
          <option value="">Selecione a turma</option>{(data?.classes ?? []).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Button type="submit" isLoading={creating} loadingLabel="Criando..." disabled={!data?.versions.length || !data?.classes.length}>Criar e liberar</Button>
      </form>

      <section className="feature-panel">
        <div className="panel-heading"><div><span className="section-heading__eyebrow">RESPOSTAS INDIVIDUAIS</span><h2>Fila de correção</h2></div><span className="page-count">{pending.length}</span></div>
        {isLoading ? <ListSkeleton rows={4}/> : error ? <p className="inline-error" role="alert">{describeSupabaseError("Fila de atividades", error)}</p> :
          pending.length === 0 ? <EmptyState icon="fa-check-circle" title="Nenhuma resposta pendente" description="Quando os alunos enviarem atividades, elas aparecerão aqui individualmente."/> :
          <div className="student-list">{pending.map(r=><button type="button" className="student-row activity-response-row" key={r.id} onClick={()=>{setSelected(r);setFeedback("");setNotice("");}}>
            <span className="student-row__avatar"><i className="fa-solid fa-file-pen"/></span><span className="student-row__copy"><strong>{studentName(r)}</strong><small>{r.activity?.[0]?.title ?? "Atividade"} · Tentativa {r.attempt_number} · {new Date(r.submitted_at).toLocaleDateString("pt-BR")}</small></span><span className="status-pill">Corrigir</span>
          </button>)}</div>}
      </section>
    </div>

    {selected ? <section className="feature-panel evaluation-panel">
      <div className="panel-heading"><div><span className="section-heading__eyebrow">CORREÇÃO INDIVIDUAL</span><h2>{studentName(selected)}</h2></div><button type="button" className="icon-button" onClick={()=>setSelected(null)} aria-label="Fechar correção"><i className="fa-solid fa-xmark"/></button></div>
      <p><strong>{selected.activity?.[0]?.title}</strong></p><p>{selected.activity?.[0]?.instructions}</p>
      <div className="student-answer"><span>RESPOSTA DO ALUNO</span><p>{selected.response_text}</p></div>
      <Button type="button" variant="secondary" isLoading={aiLoading} loadingLabel="Analisando..." onClick={suggestWithAI}>Sugerir correção com IA</Button>
      <form className="form-panel" onSubmit={publishEvaluation}>
        <label htmlFor="evaluation-result">Resultado</label><select id="evaluation-result" value={result} onChange={e=>setResult(e.target.value)}><option value="correct">Correto</option><option value="almost">Quase lá</option><option value="review">Precisa revisar</option></select>
        <label htmlFor="evaluation-feedback">Feedback para o aluno</label><textarea id="evaluation-feedback" rows={5} value={feedback} onChange={e=>setFeedback(e.target.value)} required maxLength={6000}/>
        <Button type="submit" isLoading={saving} loadingLabel="Enviando..." disabled={!feedback.trim()}>Enviar correção ao aluno</Button>
      </form>
    </section> : null}
  </section>;
}
