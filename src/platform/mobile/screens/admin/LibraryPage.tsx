import { useEffect, useMemo, useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { describeSupabaseError } from "../../../../lib/supabaseError";
import { Button } from "../../../../components/ui/Button";
import { EmptyState } from "../../../../components/ui/EmptyState";
import { PageTitle } from "../../../../components/ui/PageTitle";
import { ListSkeleton } from "../../../../components/ui/Skeletons";
import { useCachedQuery } from "../../../../lib/queryCache";

type Course = {id:string;name:string};
type Module = {id:string;course_id:string;title:string;position:number};
type Unit = {id:string;module_id:string;title:string;position:number;current_version_id:string|null};
type UnitVersion = {id:string;unit_id:string;version_number:number};
type ClassRow = {id:string;name:string};
type Release = {id:string;class_id:string;unit_id:string;released_at:string};
type LibraryData = {courses:Course[];modules:Module[];units:Unit[];versions:UnitVersion[];classes:ClassRow[];releases:Release[]};

export function LibraryPage(){
  const {data,isLoading,error,refetch}=useCachedQuery<LibraryData>("admin:library",async()=>{
    if(!supabase)throw new Error("Supabase não configurado.");
    const [courses,modules,units,versions,classes,releases]=await Promise.all([
      supabase.from("courses").select("id,name").order("name"),
      supabase.from("modules").select("id,course_id,title,position").order("position"),
      supabase.from("units").select("id,module_id,title,position,current_version_id").order("position"),
      supabase.from("unit_versions").select("id,unit_id,version_number").order("version_number",{ascending:false}),
      supabase.from("classes").select("id,name").order("name"),
      supabase.from("unit_releases").select("id,class_id,unit_id,released_at"),
    ]);
    for(const q of [courses,modules,units,versions,classes,releases])if(q.error)throw q.error;
    return {courses:(courses.data??[]) as Course[],modules:(modules.data??[]) as Module[],units:(units.data??[]) as Unit[],versions:(versions.data??[]) as UnitVersion[],classes:(classes.data??[]) as ClassRow[],releases:(releases.data??[]) as Release[]};
  },30000);
  const [courseName,setCourseName]=useState("");
  const [courseId,setCourseId]=useState("");
  const [moduleName,setModuleName]=useState("");
  const [moduleId,setModuleId]=useState("");
  const [unitName,setUnitName]=useState("");
  const [unitDescription,setUnitDescription]=useState("");
  const [releaseUnitId,setReleaseUnitId]=useState("");
  const [releaseClassId,setReleaseClassId]=useState("");
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState("");
  const [noticeError,setNoticeError]=useState(false);

  const modulesForCourse=useMemo(()=>data?.modules.filter(m=>m.course_id===courseId)??[],[data?.modules,courseId]);
  useEffect(()=>{if(!courseId&&data?.courses[0])setCourseId(data.courses[0].id)},[data?.courses,courseId]);
  useEffect(()=>{if(!moduleId&&modulesForCourse[0])setModuleId(modulesForCourse[0].id);if(moduleId&&!modulesForCourse.some(m=>m.id===moduleId))setModuleId(modulesForCourse[0]?.id??"")},[modulesForCourse,moduleId]);

  async function runMutation(label:string,operation:()=>Promise<void>){
    setSaving(true);setNotice("");setNoticeError(false);
    try{await operation();await refetch();setNotice(label)}catch(cause){setNotice(describeSupabaseError("Biblioteca",cause));setNoticeError(true)}finally{setSaving(false)}
  }
  async function createCourse(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const client=supabase;if(!client)return;
    await runMutation("Curso criado.",async()=>{const {error:saveError}=await client.from("courses").insert({name:courseName.trim(),language_code:"en"});if(saveError)throw saveError;setCourseName("")});
  }
  async function createModule(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const client=supabase;if(!client||!courseId)return;
    await runMutation("Módulo criado.",async()=>{const {error:saveError}=await client.rpc("create_module_for_course",{p_course_id:courseId,p_title:moduleName.trim()});if(saveError)throw saveError;setModuleName("")});
  }
  async function createUnit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const client=supabase;if(!client||!moduleId)return;
    await runMutation("Unidade criada com a primeira versão de conteúdo.",async()=>{const {error:saveError}=await client.rpc("create_unit_with_version",{p_module_id:moduleId,p_title:unitName.trim(),p_description:unitDescription.trim()});if(saveError)throw saveError;setUnitName("");setUnitDescription("")});
  }
  async function releaseUnit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const client=supabase;if(!client||!releaseUnitId||!releaseClassId)return;
    await runMutation("Unidade liberada para a turma. As atividades associadas ficam disponíveis aos alunos matriculados.",async()=>{const {error:saveError}=await client.rpc("release_unit_to_class",{p_unit_id:releaseUnitId,p_class_id:releaseClassId});if(saveError)throw saveError});
  }
  const unitLabel=(unit:Unit)=>{const module=data?.modules.find(m=>m.id===unit.module_id);const course=data?.courses.find(c=>c.id===module?.course_id);return [course?.name,module?.title,unit.title].filter(Boolean).join(" / ")};

  return <section className="feature-page">
    <PageTitle title="Biblioteca"/>
    {notice?<p className={noticeError?"inline-error":"inline-success"} role="status">{notice}</p>:null}
    {isLoading?<ListSkeleton rows={4}/>:error?<p className="inline-error" role="alert">{describeSupabaseError("Biblioteca",error)}</p>:<div className="library-layout">
      <div className="library-forms">
        <form className="feature-panel library-form" onSubmit={createCourse}>
          <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-book"/></span><div><h2>Novo curso</h2><small>Organize o conteúdo por curso.</small></div></div>
          <label htmlFor="course-name">Nome do curso</label><input id="course-name" value={courseName} onChange={e=>setCourseName(e.target.value)} maxLength={120} required placeholder="Ex.: English Foundations"/>
          <Button type="submit" isLoading={saving} disabled={!courseName.trim()}>Criar curso</Button>
        </form>
        <form className="feature-panel library-form" onSubmit={createModule}>
          <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-layer-group"/></span><div><h2>Novo módulo</h2></div></div>
          <label htmlFor="module-course">Curso</label><select id="module-course" value={courseId} onChange={e=>{setCourseId(e.target.value);setModuleId("")}} required><option value="">Selecione</option>{(data?.courses??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <label htmlFor="module-title">Nome do módulo</label><input id="module-title" value={moduleName} onChange={e=>setModuleName(e.target.value)} maxLength={160} required/>
          <Button type="submit" isLoading={saving} disabled={!courseId||!moduleName.trim()}>Criar módulo</Button>
        </form>
        <form className="feature-panel library-form" onSubmit={createUnit}>
          <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-file-lines"/></span><div><h2>Nova unidade</h2></div></div>
          <label htmlFor="unit-module">Módulo</label><select id="unit-module" value={moduleId} onChange={e=>setModuleId(e.target.value)} required><option value="">Selecione</option>{(data?.modules??[]).map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select>
          <label htmlFor="unit-title">Nome da unidade</label><input id="unit-title" value={unitName} onChange={e=>setUnitName(e.target.value)} maxLength={160} required/>
          <label htmlFor="unit-description">Conteúdo / orientação (opcional)</label><textarea id="unit-description" rows={3} value={unitDescription} onChange={e=>setUnitDescription(e.target.value)} maxLength={8000}/>
          <Button type="submit" isLoading={saving} disabled={!moduleId||!unitName.trim()}>Criar unidade</Button>
        </form>
        <form className="feature-panel library-form" onSubmit={releaseUnit}>
          <div className="form-panel__heading"><span className="form-panel__icon"><i className="fa-solid fa-share-from-square"/></span><div><h2>Liberar unidade</h2><small>Disponibiliza as atividades da unidade.</small></div></div>
          <label htmlFor="release-unit">Unidade</label><select id="release-unit" value={releaseUnitId} onChange={e=>setReleaseUnitId(e.target.value)} required><option value="">Selecione</option>{(data?.units??[]).map(u=><option key={u.id} value={u.id}>{unitLabel(u)}</option>)}</select>
          <label htmlFor="release-class">Turma</label><select id="release-class" value={releaseClassId} onChange={e=>setReleaseClassId(e.target.value)} required><option value="">Selecione</option>{(data?.classes??[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <Button type="submit" isLoading={saving} disabled={!releaseUnitId||!releaseClassId}>Liberar conteúdo</Button>
        </form>
      </div>
      <section className="feature-panel library-tree">
        <div className="panel-heading"><div><span className="section-heading__eyebrow">ESTRUTURA PEDAGÓGICA</span><h2>Cursos e unidades</h2></div><span className="page-count">{data?.units.length??0}</span></div>
        {(data?.courses??[]).length===0?<EmptyState icon="fa-book-open" title="Biblioteca vazia" description="Crie um curso para começar a organizar módulos e unidades."/>:
        (data?.courses??[]).map(course=><article className="library-course" key={course.id}>
          <h3><i className="fa-solid fa-book"/> {course.name}</h3>
          {(data?.modules??[]).filter(m=>m.course_id===course.id).map(module=><div className="library-module" key={module.id}>
            <strong><i className="fa-solid fa-layer-group"/> {module.title}</strong>
            {(data?.units??[]).filter(u=>u.module_id===module.id).map(unit=>{
              const released=(data?.releases??[]).filter(r=>r.unit_id===unit.id);
              const currentVersion=data?.versions.find(v=>v.id===unit.current_version_id);
              return <div className="library-unit" key={unit.id}><span><i className="fa-regular fa-file-lines"/> {unit.title} <small>{currentVersion?"v"+currentVersion.version_number:"Sem versão"}</small></span><small>{released.length} turma(s) com acesso</small></div>
            })}
            {(data?.units??[]).filter(u=>u.module_id===module.id).length===0?<small className="library-empty">Nenhuma unidade neste módulo.</small>:null}
          </div>)}
        </article>)}
      </section>
    </div>}
  </section>;
}
