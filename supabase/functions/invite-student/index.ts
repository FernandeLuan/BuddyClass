// Invite or link a Buddy Class student without exposing the service-role key.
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

async function findAuthUserByEmail(
  adminClient: ReturnType<typeof createClient>,
  email: string,
) {
  const perPage = 1000;
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error) return { user: null, error };
    const user = data.users.find(
      (candidate) => candidate.email?.trim().toLowerCase() === email,
    );
    if (user) return { user, error: null };
    if (data.users.length < perPage) break;
  }
  return { user: null, error: null };
}

async function provisionStudent(
  adminClient: ReturnType<typeof createClient>,
  input: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    accountStatus: "active" | "invited";
  },
) {
  const { error: profileError } = await adminClient.from("profiles").upsert({
    id: input.id,
    full_name: input.fullName,
    email: input.email,
    phone: input.phone,
    role: "student",
  }, { onConflict: "id" });

  if (profileError) {
    return { ok: false, stage: "profile" as const };
  }

  const { error: studentProfileError } = await adminClient.from("student_profiles").upsert({
    profile_id: input.id,
    account_status: input.accountStatus,
  }, { onConflict: "profile_id" });

  if (studentProfileError) {
    return { ok: false, stage: "student_profile" as const };
  }

  return { ok: true as const };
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
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Sessão não informada." }, 401);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser();
  if (authError || !authData.user) return jsonResponse({ error: "Sessão inválida." }, 401);

  const { data: callerProfile, error: callerProfileError } = await authClient
    .from("profiles").select("role").eq("id", authData.user.id).maybeSingle();
  if (callerProfileError || callerProfile?.role !== "admin") {
    return jsonResponse({ error: "Somente o administrador pode cadastrar alunos." }, 403);
  }

  let body: {
    full_name?: unknown;
    email?: unknown;
    phone?: unknown;
    class_id?: unknown;
    link_existing_account?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Dados do aluno inválidos." }, 400);
  }

  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const classId = typeof body.class_id === "string" && body.class_id.trim() ? body.class_id.trim() : null;
  const linkExistingAccount = body.link_existing_account === true;

  if (fullName.length < 2 || fullName.length > 160) {
    return jsonResponse({ error: "Informe o nome completo do aluno." }, 400);
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ error: "Informe um e-mail válido." }, 400);
  }
  if (phone.length > 30) return jsonResponse({ error: "O telefone deve ter no máximo 30 caracteres." }, 400);
  if (classId && !/^[0-9a-f-]{36}$/i.test(classId)) {
    return jsonResponse({ error: "Turma inválida." }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (classId) {
    const { data: targetClass, error: classError } = await adminClient
      .from("classes").select("id").eq("id", classId).maybeSingle();
    if (classError || !targetClass) return jsonResponse({ error: "A turma selecionada não foi encontrada." }, 404);
  }

  const [{ data: existingProfile, error: existingProfileError }, authLookup] = await Promise.all([
    adminClient.from("profiles").select("id,role").ilike("email", email).limit(1).maybeSingle(),
    findAuthUserByEmail(adminClient, email),
  ]);
  if (existingProfileError) {
    return jsonResponse({ error: "Não foi possível verificar se o e-mail já está cadastrado." }, 500);
  }
  if (authLookup.error) {
    return jsonResponse({ error: "Não foi possível consultar a conta de autenticação. Tente novamente." }, 500);
  }

  const existingAuthUser = authLookup.user;
  let existingStudentProfile = null;

  if (existingProfile) {
    if (existingProfile.role !== "student") {
      return jsonResponse({ error: "Este e-mail já pertence a uma conta administrativa." }, 409);
    }
    const { data, error } = await adminClient.from("student_profiles")
      .select("profile_id").eq("profile_id", existingProfile.id).maybeSingle();
    if (error) return jsonResponse({ error: "Não foi possível verificar o cadastro do aluno." }, 500);
    existingStudentProfile = data;
    if (existingStudentProfile) {
      return jsonResponse({ error: "Já existe um aluno cadastrado com esse e-mail. Consulte a lista de alunos." }, 409);
    }
  }

  let studentId: string;
  let linkedExistingAccount = false;
  let accountStatus: "active" | "invited";

  if (linkExistingAccount) {
    if (!existingAuthUser) {
      return jsonResponse({ error: "A conta de autenticação não foi encontrada. Tente cadastrar o aluno novamente." }, 404);
    }
    if (!existingAuthUser.email_confirmed_at && !existingAuthUser.invited_at) {
      return jsonResponse({
        code: "AUTH_USER_UNCONFIRMED",
        error: "Esta conta ainda não confirmou o e-mail e não possui um convite administrativo. Confirme a conta antes de vinculá-la.",
      }, 409);
    }
    if (existingProfile && existingProfile.id !== existingAuthUser.id) {
      return jsonResponse({ error: "O perfil existente não corresponde à identidade de autenticação deste e-mail." }, 409);
    }

    studentId = existingAuthUser.id;
    accountStatus = existingAuthUser.email_confirmed_at ? "active" : "invited";
    linkedExistingAccount = true;
  } else if (existingAuthUser) {
    return jsonResponse({
      code: "AUTH_USER_EXISTS_NO_PROFILE",
      error: existingAuthUser.email_confirmed_at
        ? "Este e-mail já possui uma conta confirmada, mas ainda não está vinculado ao Buddy Class. Confirme abaixo para cadastrá-lo como aluno."
        : "Este e-mail já possui uma conta de autenticação. Confirme abaixo para concluir o cadastro e manter o acesso pendente até a confirmação.",
    }, 409);
  } else {
    const inviteOptions: { data: { full_name: string }; redirectTo?: string } = {
      data: { full_name: fullName },
    };
    if (appOrigin) inviteOptions.redirectTo = appOrigin;

    const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      inviteOptions,
    );
    if (inviteError || !inviteData.user) {
      const code = String((inviteError as { code?: string } | null)?.code ?? "").toLowerCase();
      const message = String(inviteError?.message ?? "").toLowerCase();

      if (
        code === "over_email_send_rate_limit" ||
        /email rate limit exceeded|over_email_send_rate_limit/.test(message)
      ) {
        return jsonResponse({
          code: "EMAIL_RATE_LIMIT",
          error: "O Supabase atingiu o limite de envio de convites por e-mail. O convite não foi enviado. Configure um SMTP próprio em Authentication → SMTP Settings ou aguarde a liberação do limite e tente novamente.",
        }, 429);
      }

      if (
        code === "email_address_not_authorized" ||
        /email address not authorized|email_address_not_authorized/.test(message)
      ) {
        return jsonResponse({
          code: "EMAIL_ADDRESS_NOT_AUTHORIZED",
          error: "O SMTP padrão do Supabase só envia e-mails para endereços autorizados da equipe do projeto. Para convidar alunos externos, configure um SMTP próprio em Authentication → SMTP Settings.",
        }, 502);
      }

      return jsonResponse({
        error: "Não foi possível enviar o convite. Verifique o endereço e a configuração de e-mail do Supabase.",
      }, 502);
    }

    studentId = inviteData.user.id;
    const { data: latestAuthData, error: latestAuthError } = await adminClient.auth.admin.getUserById(studentId);
    if (latestAuthError || !latestAuthData.user) {
      return jsonResponse({
        code: "AUTH_USER_EXISTS_NO_PROFILE",
        error: "O convite foi enviado, mas não foi possível validar a conta criada. Tente vincular a conta existente.",
      }, 502);
    }
    accountStatus = latestAuthData.user.email_confirmed_at ? "active" : "invited";
  }

  const provisioned = await provisionStudent(adminClient, {
    id: studentId,
    fullName,
    email,
    phone: phone || null,
    accountStatus,
  });
  if (!provisioned.ok) {
    return jsonResponse({
      code: "AUTH_USER_EXISTS_NO_PROFILE",
      error: provisioned.stage === "profile"
        ? "A conta existe, mas não foi possível criar o perfil do aluno. Tente vincular a conta existente novamente."
        : "O perfil básico foi salvo, mas não foi possível concluir o acesso do aluno. Tente novamente.",
    }, 500);
  }

  const warnings: string[] = [];
  if (classId) {
    const { error: enrollmentError } = await adminClient.from("enrollments").upsert(
      { class_id: classId, student_id: studentId, status: "active" },
      { onConflict: "class_id,student_id" },
    );
    if (enrollmentError) {
      warnings.push("O cadastro foi concluído, mas a matrícula na turma não foi concluída.");
    }
  }

  return jsonResponse({
    success: true,
    student_id: studentId,
    linked_existing_account: linkedExistingAccount,
    account_status: accountStatus,
    message: linkedExistingAccount
      ? accountStatus === "active"
        ? "Conta existente vinculada como aluno. O acesso já está liberado; o aluno pode entrar com o provedor que já utiliza ou redefinir a senha."
        : "Conta existente vinculada. O acesso ficará pendente até a confirmação do convite."
      : "Aluno cadastrado. O convite foi enviado por e-mail; o aluno definirá a senha ao aceitar o convite.",
    warnings,
  }, 201);
});
