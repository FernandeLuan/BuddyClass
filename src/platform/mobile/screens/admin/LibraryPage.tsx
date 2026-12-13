import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";

type Course={id:string;name:string};type Module={id:string;course_id:string;title:string;position:number};type Unit={id:string;module_id:string;title:string;position:number;current_version_id:string|null};type ClassRow={id:string;name:string};
export function LibraryPage(){
 const [courses,setCourses]=useState<Course[]>([]);const [modules,setModules]=useState<Module[]>([]);const [units,setUnits]=useState<Unit[]>([]);const [classes,setClasses]=useState<ClassRow[]>([]);
 const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [courseId,setCourseId]=useState("");const [moduleId,setModuleId]=useState("");const [classId,setClassId]=useState("");
 const [newCourse,setNewCourse]=useState("");const [newModule,setNewModule]=useState("");const [unitTitle,setUnitTitle]=useState("");const [description,setDescription]=useState("");const [preparation,setPreparation]=useState("");const [saving,setSaving]=useState(false);
 async function load(){if(!supabase){setError("Supabase não configurado.");setLoading(false);return;}setLoading(true);try{
  const [c,m,u,cl]=await Promise.all([supabase.from("courses").select("id,name").order("name"),supabase.from("modules").select("id,course_id,title,position").order("position"),supabase.from("units").select("id,module_id,title,position,current_version_id").is("archived_at",null).order("position"),supabase.from("classes").select("id,name").order("name")]);
  for(const q of [c,m,u,cl])if(q.error)throw q.error;setCourses((c.data??[]) as Course[]);setModules((m.data??[]) as Module[]);setUnits((u.data??[]) as Unit[]);setClasses((cl.data??[]) as ClassRow[]);
 }catch(e){setError(describeSupabaseError("Biblioteca",e));}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 const filtered=modules.filter(m=>m.course_id===courseId);
 async function create(e:FormEvent){e.preventDefault();if(!supabase)return;setSaving(true);setError("");setNotice("");try{
  let cId=courseId;if(newCourse.trim()){const {data,error}=await supabase.from("courses").insert({name:newCourse.trim(),language_code:"en"}).select("id").single();if(error)throw error;cId=data.id;}
  if(!cId)throw new Error("Selecione ou crie um curso.");
  let mId=moduleId;if(newModule.trim()){const {data,error}=await supabase.rpc("create_module_for_course",{p_course_id:cId,p_title:newModule.trim()});if(error)throw error;mId=data as string;}
  if(!mId)throw new Error("Selecione ou crie um módulo.");
  const {data:unitId,error:unitError}=await supabase.rpc("create_unit_with_version",{p_module_id:mId,p_title:unitTitle.trim(),p_description:description.trim()});if(unitError)throw unitError;
  if(preparation.trim()){
   const {data:version,error:vError}=await supabase.from("unit_versions").select("id").eq("unit_id",unitId).eq("version_number",1).single();if(vError)throw vError;
   const {error}=await supabase.from("unit_sections").insert({unit_version_id:version.id,section_type:"preparation",title:"Preparação pré-aula",body:{content:preparation.trim()},position:1});if(error)throw error;
  }
  if(classId){const {error}=await supabase.rpc("release_unit_to_class",{p_unit_id:unitId,p_class_id:classId});if(error)throw error;}
  setNewCourse("");setNewModule("");setUnitTitle("");setDescription("");setPreparation("");setNotice("Unidade criada. Você já pode criar atividades para ela.");await load();
 }catch(e){setError(describeSupabaseError("Criação de unidade",e));}finally{setSaving(false);}}
 return <section className="feature-page"><PageTitle title="Biblioteca" count={units.length} countLabel="unidades"/>{notice?<p className="inline-success" role="status">{notice}</p>:null}{error?<p className="inline-error" role="alert">{error}</p>:null}
  <div className="classes-layout"><form className="feature-panel form-panel" onSubmit={create}><div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-book-open"/></span><div><h2>Nova unidade</h2></div></div>
   <label htmlFor="course">Curso existente</label><select id="course" value={courseId} onChange={e=>{setCourseId(e.target.value);setModuleId("");}}><option value="">Selecione</option>{courses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
   <label htmlFor="new-course">Ou criar curso</label><input id="new-course" value={newCourse} onChange={e=>setNewCourse(e.target.value)} placeholder="Ex.: Inglês geral"/>
   <label htmlFor="module">Módulo existente</label><select id="module" value={moduleId} onChange={e=>setModuleId(e.target.value)} disabled={!courseId}><option value="">Selecione</option>{filtered.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select>
   <label htmlFor="new-module">Ou criar módulo</label><input id="new-module" value={newModule} onChange={e=>setNewModule(e.target.value)} placeholder="Ex.: Present simple"/>
   <label htmlFor="unit-title">Nome da unidade</label><input id="unit-title" value={unitTitle} onChange={e=>setUnitTitle(e.target.value)} required maxLength={160}/>
   <label htmlFor="unit-description">Conteúdo da aula</label><textarea id="unit-description" rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Explicações, exemplos e sequência da aula."/>
   <label htmlFor="unit-prep">Preparação pré-aula</label><textarea id="unit-prep" rows={4} value={preparation} onChange={e=>setPreparation(e.target.value)} placeholder="Vocabulário e orientações para o aluno estudar antes da aula."/>
   <label htmlFor="release-class">Liberar unidade para turma (opcional)</label><select id="release-class" value={classId} onChange={e=>setClassId(e.target.value)}><option value="">Não liberar agora</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
   <Button type="submit" isLoading={saving} loadingLabel="Criando...">Criar unidade</Button>
  </form>
  <section className="feature-panel"><div className="panel-heading"><div><span className="section-heading__eyebrow">CONTEÚDO PEDAGÓGICO</span><h2>Unidades criadas</h2></div><span className="page-count">{units.length}</span></div>
   {loading?<ListSkeleton rows={4}/>:!units.length?<EmptyState icon="fa-book" title="Biblioteca vazia" description="Crie seu primeiro curso, módulo e unidade."/>:<div className="student-list">{units.map(u=>{const m=modules.find(x=>x.id===u.module_id);return <article className="student-row" key={u.id}><span className="student-row__avatar"><i className="fa-solid fa-book"/></span><span className="student-row__copy"><strong>{u.title}</strong><small>{m?.title??"Módulo"} · {courses.find(c=>c.id===m?.course_id)?.name??"Curso"}</small></span><span className="status-pill">{u.current_version_id?"Publicada":"Rascunho"}</span></article>;})}</div>}
  </section></div></section>;
}
