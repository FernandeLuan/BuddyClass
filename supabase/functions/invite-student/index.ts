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

  if (fullName.length < 2 || fullName.length > 160) return jsonResponse({ error: "Informe o nome completo do aluno." }, 400);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse({ error: "Informe um e-mail válido." }, 400);
  if (phone.length > 30) return jsonResponse({ error: "O telefone deve ter no máximo 30 caracteres." }, 400);
  if (classId && !/^[0-9a-f-]{36}$/i.test(classId)) return jsonResponse({ error: "Turma inválida." }, 400);

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: existingProfile, error: existingError } = await adminClient
    .from("profiles").select("id,role").ilike("email", email).limit(1).maybeSingle();
  if (existingError) return jsonResponse({ error: "Não foi possível verificar se o e-mail já está cadastrado." }, 500);

  let existingStudentProfile = null;
  if (existingProfile) {
    const { data, error } = await adminClient.from("student_profiles")
      .select("profile_id").eq("profile_id", existingProfile.id).maybeSingle();
    if (error) return jsonResponse({ error: "Não foi possível verificar o cadastro do aluno." }, 500);
    existingStudentProfile = data;

    if (existingProfile.role !== "student" || existingStudentProfile) {
      return jsonResponse({ error: "Já existe um aluno cadastrado com esse e-mail. Consulte a lista de alunos." }, 409);
    }
    if (!linkExistingAccount) {
      return jsonResponse({
        code: "AUTH_USER_EXISTS_NO_PROFILE",
        error: "Esta conta já possui um perfil incompleto no Buddy Class. Confirme abaixo para concluir o cadastro do aluno.",
      }, 409);
    }
  }

  if (classId) {
    const { data: targetClass, error: classError } = await adminClient
      .from("classes").select("id").eq("id", classId).maybeSingle();
    if (classError || !targetClass) return jsonResponse({ error: "A turma selecionada não foi encontrada." }, 404);
  }

  let studentId: string;
  let linkedExistingAccount = false;
  const warnings: string[] = [];

  if (linkExistingAccount) {
    const { user: existingAuthUser, error: lookupError } = await findAuthUserByEmail(adminClient, email);
    if (lookupError) {
      return jsonResponse({ error: "Não foi possível localizar a conta existente. Tente novamente." }, 500);
    }
    if (!existingAuthUser) {
      return jsonResponse({ error: "A conta de autenticação não foi encontrada. Tente cadastrar o aluno novamente." }, 404);
    }
    if (!existingAuthUser.email_confirmed_at) {
      return jsonResponse({
        code: "AUTH_USER_UNCONFIRMED",
        error: "Esta conta ainda não confirmou o e-mail. Conclua a confirmação antes de vinculá-la ao Buddy Class.",
      }, 409);
    }
    if (existingProfile && existingProfile.id !== existingAuthUser.id) {
      return jsonResponse({ error: "O perfil existente não corresponde à identidade de autenticação deste e-mail." }, 409);
    }

    studentId = existingAuthUser.id;
    const { error: profileUpsertError } = await adminClient.from("profiles").upsert({
      id: studentId,
      full_name: fullName,
      email,
      phone: phone || null,
      role: "student",
    }, { onConflict: "id" });
    if (profileUpsertError) {
      return jsonResponse({ error: "Não foi possível criar ou atualizar o perfil do aluno para a conta existente." }, 500);
    }

    const { error: studentProfileUpsertError } = await adminClient.from("student_profiles").upsert({
      profile_id: studentId,
      account_status: "active",
    }, { onConflict: "profile_id" });
    if (studentProfileUpsertError) {
      return jsonResponse({
        error: "O perfil básico foi salvo, mas não foi possível concluir o acesso do aluno. Tente novamente.",
      }, 500);
    }
    linkedExistingAccount = true;
  } else {
    const inviteOptions: { data: { full_name: string }; redirectTo?: string } = {
      data: { full_name: fullName },
    };
    if (appOrigin) inviteOptions.redirectTo = appOrigin;
    const { data, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, inviteOptions);
    if (inviteError || !data.user) {
      const duplicate = /already|registered|exists/i.test(inviteError?.message ?? "");
      if (duplicate) {
        const { user: existingAuthUser, error: lookupError } = await findAuthUserByEmail(adminClient, email);
        if (lookupError) {
          return jsonResponse({ error: "O e-mail já está registrado, mas não foi possível verificar a conta existente." }, 500);
        }
        if (existingAuthUser?.email_confirmed_at) {
          return jsonResponse({
            code: "AUTH_USER_EXISTS_NO_PROFILE",
            error: "Este e-mail já possui uma conta confirmada no Google ou no Supabase, mas ainda não está vinculado ao Buddy Class. Confirme abaixo para cadastrá-lo como aluno.",
          }, 409);
        }
        return jsonResponse({
          code: "AUTH_USER_UNCONFIRMED",
          error: "Já existe uma conta não confirmada com esse e-mail. Conclua a confirmação antes de vinculá-la ao Buddy Class.",
        }, 409);
      }
      return jsonResponse({
        error: "Não foi possível enviar o convite. Verifique o endereço e a configuração de e-mail do Supabase.",
      }, 502);
    }

    studentId = data.user.id;
    const { data: latestAuthData, error: latestAuthError } = await adminClient.auth.admin.getUserById(studentId);
    if (latestAuthError || !latestAuthData.user) {
      return jsonResponse({
        code: "AUTH_USER_EXISTS_NO_PROFILE",
        error: "O convite foi enviado, mas não foi possível concluir o perfil do aluno. Tente vincular a conta existente.",
      }, 502);
    }

    const accountStatus = latestAuthData.user.email_confirmed_at ? "active" : "invited";
    const { error: profileUpsertError } = await adminClient.from("profiles").upsert({
      id: studentId,
      full_name: fullName,
      email,
      phone: phone || null,
      role: "student",
    }, { onConflict: "id" });
    if (profileUpsertError) {
      return jsonResponse({
        code: "AUTH_USER_EXISTS_NO_PROFILE",
        error: "O convite foi enviado, mas não foi possível criar o perfil do aluno. Tente vincular a conta existente.",
      }, 502);
    }

    const { error: studentProfileUpsertError } = await adminClient.from("student_profiles").upsert({
      profile_id: studentId,
      account_status: accountStatus,
    }, { onConflict: "profile_id" });
    if (studentProfileUpsertError) {
      return jsonResponse({
        code: "AUTH_USER_EXISTS_NO_PROFILE",
        error: "O convite foi enviado, mas não foi possível concluir o acesso do aluno. Tente vincular a conta existente.",
      }, 502);
    }
  }
    const { data: targetClass, error: classError } = await adminClient
      .from("classes").select("id").eq("id", classId).maybeSingle();
    if (classError || !targetClass) return jsonResponse({ error: "A turma selecionada não foi encontrada." }, 404);
  }

  let studentId: string;
  let linkedExistingAccount = false;
  const warnings: string[] = [];

  if (linkExistingAccount) {
    const { user: existingAuthUser, error: lookupError } = await findAuthUserByEmail(adminClient, email);
    if (lookupError) {
      return jsonResponse({ error: "Não foi possível localizar a conta existente. Tente novamente." }, 500);
    }
    if (!existingAuthUser) {
      return jsonResponse({ error: "A conta de autenticação não foi encontrada. Tente cadastrar o aluno novamente." }, 404);
    }
    if (!existingAuthUser.email_confirmed_at) {
      return jsonResponse({
        code: "AUTH_USER_UNCONFIRMED",
        error: "Esta conta ainda não confirmou o e-mail. Conclua a confirmação antes de vinculá-la ao Buddy Class.",
      }, 409);
    }

    studentId = existingAuthUser.id;
    const { error: profileInsertError } = await adminClient.from("profiles").insert({
      id: studentId,
      full_name: fullName,
      email,
      phone: phone || null,
      role: "student",
    });
    if (profileInsertError) {
      return jsonResponse({
        error: profileInsertError.code === "23505"
          ? "Esta conta já foi vinculada ao Buddy Class. Atualize a lista de alunos."
          : "Não foi possível criar o perfil do aluno para a conta existente.",
      }, profileInsertError.code === "23505" ? 409 : 500);
    }

    const { error: studentProfileError } = await adminClient.from("student_profiles").insert({
      profile_id: studentId,
      account_status: "active",
    });
    if (studentProfileError) {
      await adminClient.from("profiles").delete().eq("id", studentId);
      return jsonResponse({
        error: "Não foi possível concluir o perfil do aluno. Nenhum acesso foi liberado; tente novamente.",
      }, 500);
    }
    linkedExistingAccount = true;
  } else {
    const inviteOptions: { data: { full_name: string }; redirectTo?: string } = {
      data: { full_name: fullName },
    };
    if (appOrigin) inviteOptions.redirectTo = appOrigin;
    const { data, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, inviteOptions);
    if (inviteError || !data.user) {
      const duplicate = /already|registered|exists/i.test(inviteError?.message ?? "");
      if (duplicate) {
        const { user: existingAuthUser, error: lookupError } = await findAuthUserByEmail(adminClient, email);
        if (lookupError) {
          return jsonResponse({ error: "O e-mail já está registrado, mas não foi possível verificar a conta existente." }, 500);
        }
        if (existingAuthUser?.email_confirmed_at) {
          return jsonResponse({
            code: "AUTH_USER_EXISTS_NO_PROFILE",
            error: "Este e-mail já possui uma conta confirmada no Google ou no Supabase, mas ainda não está vinculado ao Buddy Class. Confirme abaixo para cadastrá-lo como aluno.",
          }, 409);
        }
        return jsonResponse({
          code: "AUTH_USER_UNCONFIRMED",
          error: "Já existe uma conta não confirmada com esse e-mail. Conclua a confirmação antes de vinculá-la ao Buddy Class.",
        }, 409);
      }
      return jsonResponse({
        error: "Não foi possível enviar o convite. Verifique o endereço e a configuração de e-mail do Supabase.",
      }, 502);
    }

    studentId = data.user.id;
    if (phone) {
      const { error } = await adminClient.from("profiles").update({ phone }).eq("id", studentId);
      if (error) warnings.push("O convite foi enviado, mas não foi possível salvar o telefone.");
    }
    const { error: statusError } = await adminClient
      .from("student_profiles").update({ account_status: "invited" }).eq("profile_id", studentId);
    if (statusError) warnings.push("O convite foi enviado, mas o status do aluno não pôde ser atualizado.");
  }
  if (classId) {
    const { error } = await adminClient.from("enrollments").upsert(
      { class_id: classId, student_id: studentId, status: "active" },
      { onConflict: "class_id,student_id" },
    );
    if (error) {
      warnings.push(linkedExistingAccount
        ? "A conta foi vinculada, mas a matrícula na turma não foi concluída."
        : "O convite foi enviado, mas a matrícula na turma não foi concluída.");
    }
  }

  return jsonResponse({
    success: true,
    student_id: studentId,
    linked_existing_account: linkedExistingAccount,
    message: linkedExistingAccount
      ? "Conta existente vinculada como aluno. O acesso ao Buddy Class já está liberado; nenhum novo convite foi enviado."
      : "Aluno cadastrado. O convite de acesso foi enviado por e-mail.",
    warnings,
  }, 201);
});
