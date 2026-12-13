// Invite a student without exposing the Supabase service-role key to the browser.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const appOrigin = Deno.env.get("APP_ORIGIN");
const corsHeaders = {
  "Access-Control-Allow-Origin": appOrigin ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Método não permitido." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "Configuração segura do Supabase incompleta. Verifique os secrets da função." }, 500);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Sessão não informada." }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser();
  if (authError || !authData.user) return jsonResponse({ error: "Sessão inválida." }, 401);

  const { data: profile, error: profileError } = await authClient
    .from("profiles").select("role").eq("id", authData.user.id).maybeSingle();
  if (profileError || profile?.role !== "admin") {
    return jsonResponse({ error: "Somente o administrador pode cadastrar alunos." }, 403);
  }

  let body: { full_name?: unknown; email?: unknown; phone?: unknown; class_id?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Dados do aluno inválidos." }, 400);
  }

  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const classId = typeof body.class_id === "string" && body.class_id.trim() ? body.class_id.trim() : null;

  if (fullName.length < 2 || fullName.length > 160) return jsonResponse({ error: "Informe o nome completo do aluno." }, 400);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Informe um e-mail válido." }, 400);
  if (phone.length > 30) return jsonResponse({ error: "O telefone deve ter no máximo 30 caracteres." }, 400);
  if (classId && !/^[0-9a-f-]{36}$/i.test(classId)) return jsonResponse({ error: "Turma inválida." }, 400);

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existingProfile, error: existingError } = await adminClient
    .from("profiles").select("id").ilike("email", email).limit(1).maybeSingle();
  if (existingError) return jsonResponse({ error: "Não foi possível verificar se o e-mail já está cadastrado." }, 500);
  if (existingProfile) return jsonResponse({ error: "Já existe uma conta com esse e-mail. Consulte o aluno na lista ou use a recuperação de acesso." }, 409);

  if (classId) {
    const { data: targetClass, error: classError } = await adminClient
      .from("classes").select("id").eq("id", classId).maybeSingle();
    if (classError || !targetClass) return jsonResponse({ error: "A turma selecionada não foi encontrada." }, 404);
  }

  const inviteOptions: { data: { full_name: string }; redirectTo?: string } = {
    data: { full_name: fullName },
  };
  if (appOrigin) inviteOptions.redirectTo = appOrigin;
  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, inviteOptions);
  if (inviteError || !inviteData.user) {
    const duplicate = /already|registered|exists/i.test(inviteError?.message ?? "");
    return jsonResponse({
      error: duplicate
        ? "Já existe uma conta com esse e-mail. Consulte o aluno na lista ou use a recuperação de acesso."
        : "Não foi possível enviar o convite. Verifique o endereço e a configuração de e-mail do Supabase.",
    }, duplicate ? 409 : 502);
  }

  const studentId = inviteData.user.id;
  const warnings: string[] = [];
  if (phone) {
    const { error } = await adminClient.from("profiles").update({ phone }).eq("id", studentId);
    if (error) warnings.push("O convite foi enviado, mas não foi possível salvar o telefone.");
  }
  const { error: statusError } = await adminClient
    .from("student_profiles").update({ account_status: "invited" }).eq("profile_id", studentId);
  if (statusError) warnings.push("O convite foi enviado, mas o status do aluno não pôde ser atualizado.");
  if (classId) {
    const { error } = await adminClient.from("enrollments").upsert(
      { class_id: classId, student_id: studentId, status: "active" },
      { onConflict: "class_id,student_id" },
    );
    if (error) warnings.push("O convite foi enviado, mas a matrícula na turma não foi concluída.");
  }

  return jsonResponse({
    success: true,
    student_id: studentId,
    message: "Aluno cadastrado. O convite de acesso foi enviado por e-mail.",
    warnings,
  }, 201);
});
