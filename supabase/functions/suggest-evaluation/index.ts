import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!authorization || !supabaseUrl || !anonKey) return json({ error: "Unauthorized" }, 401);
  if (!geminiKey) return json({ error: "AI_NOT_CONFIGURED", message: "Configure GEMINI_API_KEY nos secrets da Edge Function." }, 503);

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return json({ error: "Unauthorized" }, 401);

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return json({ error: "Forbidden" }, 403);

  let payload: { activityTitle?: string; instructions?: string; expectedAnswer?: unknown; response?: string };
  try { payload = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (!payload.activityTitle || !payload.instructions || !payload.response) {
    return json({ error: "activityTitle, instructions and response are required" }, 400);
  }
  if (payload.response.length > 12000 || payload.instructions.length > 6000) {
    return json({ error: "Input too long" }, 413);
  }

  const prompt = [
    "Você é um assistente de avaliação de inglês para um professor. Avalie a resposta do aluno com rigor pedagógico e respeito ao nível provável.",
    "Não invente critérios que não estejam nas instruções ou na resposta esperada. Considere variantes válidas do inglês.",
    "Responda SOMENTE JSON válido com as chaves result (correct|almost|review), feedback (português claro, explicando acertos e erros), suggestedCorrection (resposta-modelo em inglês), confidence (0 a 1).",
    "Se não houver resposta esperada suficiente para julgar, use review e explique a limitação.",
    "Atividade: " + payload.activityTitle,
    "Instruções: " + payload.instructions,
    "Resposta esperada: " + JSON.stringify(payload.expectedAnswer ?? {}),
    "Resposta do aluno: " + payload.response,
  ].join("\n\n");

  const aiResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(geminiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (!aiResponse.ok) {
    const detail = await aiResponse.text();
    return json({ error: "AI_PROVIDER_ERROR", message: detail.slice(0, 500) }, 502);
  }
  const result = await aiResponse.json();
  const raw = result.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof raw !== "string") return json({ error: "AI_EMPTY_RESPONSE" }, 502);
  try {
    const parsed = JSON.parse(raw);
    if (!["correct", "almost", "review"].includes(parsed.result) ||
        typeof parsed.feedback !== "string" ||
        typeof parsed.suggestedCorrection !== "string" ||
        typeof parsed.confidence !== "number") throw new Error("Invalid schema");
    return json(parsed);
  } catch {
    return json({ error: "AI_INVALID_RESPONSE" }, 502);
  }
});
