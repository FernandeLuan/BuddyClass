import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN_EMAIL = "qa-admin@buddyclass.test";
const STUDENT_EMAIL = "qa-student@buddyclass.test";
const ADMIN_NAME = "QA Admin";
const STUDENT_NAME = "QA Aluno";
const CLASS_NAME = "[QA] Turma E2E - Buddy Class";
const COURSE_NAME = "[QA] Curso E2E - Buddy Class";
const MODULE_NAME = "[QA] Módulo E2E";
const ACTIVITY_TITLE = "[QA] Atividade E2E - Apresentação pessoal";
const HIDDEN_ACTIVITY_TITLE = "[QA] Atividade não liberada - Deve ficar oculta";
const ACTIVITY_PROMPT = "QA: What is your name and what do you enjoy doing?";
const EXPECTED_ANSWER = "QA_EXPECTED_ANSWER_MUST_NEVER_BE_VISIBLE_TO_STUDENT";

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error("Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para executar a rotina de QA.");
}

const client = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function check(error, label) {
  if (error) throw new Error(label + ": " + error.message);
}

async function findOne(table, filters, columns = "id") {
  let query = client.from(table).select(columns);
  for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
  const { data, error } = await query.maybeSingle();
  check(error, "Consultar " + table);
  return data;
}

async function ensureAuthUser(email, password, fullName) {
  if (!password || password.length < 12) {
    throw new Error("A senha de " + email + " deve ter pelo menos 12 caracteres.");
  }

  const { data: listed, error: listError } = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
  check(listError, "Listar contas de QA");
  let user = listed.users.find((item) => item.email?.toLowerCase() === email.toLowerCase());

  if (user) {
    const { data, error } = await client.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    check(error, "Atualizar conta de QA " + email);
    user = data.user;
  } else {
    const { data, error } = await client.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    check(error, "Criar conta de QA " + email);
    user = data.user;
  }

  const { error: profileError } = await client.from("profiles").upsert({
    id: user.id,
    full_name: fullName,
    email,
    role: email === ADMIN_EMAIL ? "admin" : "student",
  }, { onConflict: "id" });
  check(profileError, "Provisionar perfil Buddy Class " + email);

  if (email === STUDENT_EMAIL) {
    const { error } = await client.from("student_profiles").upsert({
      profile_id: user.id,
      account_status: "active",
    }, { onConflict: "profile_id" });
    check(error, "Ativar perfil de aluno de QA");
  }

  return user.id;
}

async function ensureRecord(table, filters, values, columns = "id") {
  const existing = await findOne(table, filters, columns);
  if (existing) return existing;
  const { data, error } = await client.from(table).insert(values).select(columns).single();
  check(error, "Criar registro QA em " + table);
  return data;
}

async function seed() {
  // Validate both credentials before creating either Auth user to avoid partial fixtures.
  for (const [email, password] of [
    [ADMIN_EMAIL, process.env.QA_ADMIN_PASSWORD],
    [STUDENT_EMAIL, process.env.QA_STUDENT_PASSWORD],
  ]) {
    if (!password || password.length < 12) {
      throw new Error("A senha de " + email + " deve ter pelo menos 12 caracteres.");
    }
  }

  const adminId = await ensureAuthUser(ADMIN_EMAIL, process.env.QA_ADMIN_PASSWORD, ADMIN_NAME);
  const studentId = await ensureAuthUser(STUDENT_EMAIL, process.env.QA_STUDENT_PASSWORD, STUDENT_NAME);

  const classRow = await ensureRecord("classes", { name: CLASS_NAME }, {
    name: CLASS_NAME,
    description: "Registro fictício, criado exclusivamente para os testes automatizados do Buddy Class.",
    status: "active",
  });

  const courseRow = await ensureRecord("courses", { name: COURSE_NAME }, {
    name: COURSE_NAME,
    language_code: "en",
  });

  const moduleRow = await ensureRecord("modules", { course_id: courseRow.id, title: MODULE_NAME }, {
    course_id: courseRow.id,
    title: MODULE_NAME,
    position: 9001,
  });

  const classModule = await findOne("class_modules", {
    class_id: classRow.id,
    module_id: moduleRow.id,
  }, "class_id,module_id");
  if (!classModule) {
    const { error } = await client.from("class_modules").insert({
      class_id: classRow.id,
      module_id: moduleRow.id,
      position: 9001,
    });
    check(error, "Vincular módulo QA à turma");
  }

  const activityRow = await ensureRecord("activities", {
    module_id: moduleRow.id,
    title: ACTIVITY_TITLE,
  }, {
    module_id: moduleRow.id,
    title: ACTIVITY_TITLE,
    instructions: "Responda à pergunta em inglês. Este conteúdo é fictício e serve apenas para homologação.",
    position: 9001,
    active: true,
  });

  // Keep this activity active in the module catalog, but deliberately exclude
  // it from the released batch below. Students should count it in module
  // progress while never receiving its content.
  await ensureRecord("activities", {
    module_id: moduleRow.id,
    title: HIDDEN_ACTIVITY_TITLE,
  }, {
    module_id: moduleRow.id,
    title: HIDDEN_ACTIVITY_TITLE,
    instructions: "Conteúdo reservado para validar a liberação por etapas.",
    position: 9002,
    active: true,
  });

  const questionRow = await findOne("activity_items", {
    activity_id: activityRow.id,
    prompt: ACTIVITY_PROMPT,
  });
  let itemId = questionRow?.id;
  if (!itemId) {
    const { data, error } = await client.from("activity_items").insert({
      activity_id: activityRow.id,
      prompt: ACTIVITY_PROMPT,
      position: 1,
    }).select("id").single();
    check(error, "Criar pergunta QA");
    itemId = data.id;
  }

  const answerKey = await findOne("activity_item_keys", { activity_item_id: itemId }, "activity_item_id");
  if (!answerKey) {
    const { error } = await client.from("activity_item_keys").insert({
      activity_item_id: itemId,
      expected_answer: EXPECTED_ANSWER,
      notes: "Gabarito fictício de QA. Nunca deve ser enviado ao navegador do aluno.",
    });
    check(error, "Criar gabarito QA");
  }

  const batchRow = await ensureRecord("activity_release_batches", {
    class_id: classRow.id,
    module_id: moduleRow.id,
    batch_number: 1,
  }, {
    class_id: classRow.id,
    module_id: moduleRow.id,
    batch_number: 1,
    status: "released",
    released_at: new Date().toISOString(),
  });

  const batchItem = await findOne("activity_release_batch_items", {
    batch_id: batchRow.id,
    activity_id: activityRow.id,
  }, "batch_id,activity_id");
  if (!batchItem) {
    const { error } = await client.from("activity_release_batch_items").insert({
      batch_id: batchRow.id,
      activity_id: activityRow.id,
      position: 1,
    });
    check(error, "Incluir atividade no lote QA");
  }

  const { error: releaseError } = await client.from("activity_release_batches")
    .update({ status: "released", released_at: new Date().toISOString() })
    .eq("id", batchRow.id);
  check(releaseError, "Liberar lote QA");

  const { error: activityError } = await client.from("activities")
    .update({ active: true })
    .eq("id", activityRow.id);
  check(activityError, "Ativar atividade QA");

  const enrollment = await findOne("enrollments", {
    class_id: classRow.id,
    student_id: studentId,
  });
  if (!enrollment) {
    const { error } = await client.from("enrollments").insert({
      class_id: classRow.id,
      student_id: studentId,
      status: "active",
    });
    check(error, "Matricular aluno QA");
  } else {
    const { error } = await client.from("enrollments").update({ status: "active" }).eq("id", enrollment.id);
    check(error, "Reativar matrícula QA");
  }

  const { data: sessions, error: sessionQueryError } = await client.from("class_sessions")
    .select("id")
    .eq("class_id", classRow.id)
    .neq("status", "canceled")
    .order("starts_at", { ascending: false })
    .limit(1);
  check(sessionQueryError, "Consultar encontro QA");

  const sessionValues = {
    starts_at: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    duration_minutes: 60,
    timezone: "America/Sao_Paulo",
    status: "scheduled",
  };
  if (sessions?.length) {
    const { error } = await client.from("class_sessions")
      .update(sessionValues)
      .eq("id", sessions[0].id);
    check(error, "Atualizar encontro QA");
  } else {
    const { error } = await client.from("class_sessions").insert({
      class_id: classRow.id,
      ...sessionValues,
    });
    check(error, "Criar encontro QA");
  }

  const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const existingCharge = await findOne("charges", {
    student_id: studentId,
    amount: 149.9,
    currency: "BRL",
  });
  if (existingCharge) {
    const { error } = await client.from("charges")
      .update({ due_date: dueDate, status: "pending" })
      .eq("id", existingCharge.id);
    check(error, "Atualizar cobrança QA");
  } else {
    const { error } = await client.from("charges").insert({
      student_id: studentId,
      amount: 149.9,
      currency: "BRL",
      due_date: dueDate,
      status: "pending",
    });
    check(error, "Criar cobrança QA");
  }

  console.log(JSON.stringify({
    seeded: true,
    accounts: [ADMIN_EMAIL, STUDENT_EMAIL],
    class: CLASS_NAME,
    course: COURSE_NAME,
    module: MODULE_NAME,
    activity: ACTIVITY_TITLE,
    studentId,
    adminId,
    message: "Massa QA criada/atualizada. Não há envio de respostas ou confirmação de pagamentos.",
  }, null, 2));
}

async function removeRows(table, filters) {
  let query = client.from(table).delete();
  for (const [key, value] of Object.entries(filters)) query = query.eq(key, value);
  const { error } = await query;
  check(error, "Remover QA de " + table);
}

async function removeRowsIn(table, column, values) {
  if (!values.length) return;
  const { error } = await client.from(table).delete().in(column, values);
  check(error, "Remover QA de " + table);
}

async function cleanup() {
  const { data: profiles, error: profileError } = await client.from("profiles")
    .select("id,email")
    .in("email", [ADMIN_EMAIL, STUDENT_EMAIL]);
  check(profileError, "Localizar perfis QA");
  const userIds = (profiles ?? []).map((row) => row.id);
  const adminId = profiles?.find((row) => row.email === ADMIN_EMAIL)?.id;
  const studentId = profiles?.find((row) => row.email === STUDENT_EMAIL)?.id;

  const classRow = await findOne("classes", { name: CLASS_NAME });
  const courseRow = await findOne("courses", { name: COURSE_NAME });
  const { data: moduleRows, error: moduleQueryError } = courseRow
    ? await client.from("modules").select("id").eq("course_id", courseRow.id)
    : { data: [], error: null };
  check(moduleQueryError, "Localizar módulo QA");
  const moduleIds = (moduleRows ?? []).map((row) => row.id);

  const { data: activityRows, error: activityQueryError } = moduleIds.length
    ? await client.from("activities").select("id").in("module_id", moduleIds)
      .in("title", [ACTIVITY_TITLE, HIDDEN_ACTIVITY_TITLE])
    : { data: [], error: null };
  check(activityQueryError, "Localizar atividade QA");
  const activityIds = (activityRows ?? []).map((row) => row.id);

  const { data: itemRows, error: itemQueryError } = activityIds.length
    ? await client.from("activity_items").select("id").in("activity_id", activityIds)
    : { data: [], error: null };
  check(itemQueryError, "Localizar questões QA");
  const itemIds = (itemRows ?? []).map((row) => row.id);

  const { data: batchRows, error: batchQueryError } = classRow
    ? await client.from("activity_release_batches").select("id").eq("class_id", classRow.id)
    : { data: [], error: null };
  check(batchQueryError, "Localizar lotes QA");
  const batchIds = (batchRows ?? []).map((row) => row.id);

  const { data: enrollments, error: enrollmentQueryError } = classRow && studentId
    ? await client.from("enrollments").select("id").eq("class_id", classRow.id).eq("student_id", studentId)
    : { data: [], error: null };
  check(enrollmentQueryError, "Localizar matrícula QA");
  const enrollmentIds = (enrollments ?? []).map((row) => row.id);

  const { data: responseRows, error: responseQueryError } = enrollmentIds.length
    ? await client.from("student_responses").select("id").in("enrollment_id", enrollmentIds)
    : { data: [], error: null };
  check(responseQueryError, "Localizar respostas QA");
  const responseIds = (responseRows ?? []).map((row) => row.id);

  const { data: chargeRows, error: chargeQueryError } = studentId
    ? await client.from("charges").select("id").eq("student_id", studentId)
    : { data: [], error: null };
  check(chargeQueryError, "Localizar cobranças QA");
  const chargeIds = (chargeRows ?? []).map((row) => row.id);

  await removeRowsIn("evaluation_attempts", "response_id", responseIds);
  await removeRowsIn("student_responses", "id", responseIds);
  await removeRowsIn("help_requests", "enrollment_id", enrollmentIds);
  await removeRowsIn("payment_records", "charge_id", chargeIds);
  await removeRowsIn("charges", "id", chargeIds);
  if (studentId) {
    await removeRows("billing_schedules", { student_id: studentId });
    await removeRows("billing_profiles", { student_id: studentId });
  }
  for (const userId of userIds) {
    await removeRows("notifications", { recipient_id: userId });
  }
  await removeRowsIn("audit_logs", "actor_id", userIds);
  await removeRowsIn("activity_item_keys", "activity_item_id", itemIds);
  await removeRowsIn("activity_items", "id", itemIds);
  await removeRowsIn("activity_release_batch_items", "batch_id", batchIds);
  if (classRow) {
    await removeRows("class_sessions", { class_id: classRow.id });
    await removeRows("recurrence_rules", { class_id: classRow.id });
    await removeRows("class_modules", { class_id: classRow.id });
    if (studentId) await removeRows("enrollments", { class_id: classRow.id, student_id: studentId });
    await removeRows("activity_release_batches", { class_id: classRow.id });
  }
  await removeRowsIn("activities", "id", activityIds);
  await removeRowsIn("modules", "id", moduleIds);
  if (classRow) await removeRows("classes", { id: classRow.id });
  if (courseRow) await removeRows("courses", { id: courseRow.id });

  for (const userId of [studentId, adminId].filter(Boolean)) {
    const { error } = await client.auth.admin.deleteUser(userId);
    check(error, "Excluir conta QA " + userId);
  }

  console.log(JSON.stringify({
    cleaned: true,
    accounts: [ADMIN_EMAIL, STUDENT_EMAIL],
    class: CLASS_NAME,
    course: COURSE_NAME,
    message: "Somente os registros identificados como QA foram removidos.",
  }, null, 2));
}

if (process.argv.includes("--cleanup")) {
  await cleanup();
} else {
  await seed();
}
