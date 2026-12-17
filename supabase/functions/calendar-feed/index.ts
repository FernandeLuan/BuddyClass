import { createClient } from "npm:@supabase/supabase-js@2";

type FeedToken = { id: string; user_id: string };
type SessionRow = {
  id: string;
  starts_at: string;
  duration_minutes: number;
  meet_url: string | null;
  status: string;
  class: { name: string; meet_url: string | null } | Array<{ name: string; meet_url: string | null }> | null;
};

const encoder = new TextEncoder();

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function icsDate(value: Date): string {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function foldIcsLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 73) {
      parts.push(current);
      current = " " + character;
      bytes = 1 + size;
    } else {
      current += character;
      bytes += size;
    }
  }
  parts.push(current);
  return parts.join("\r\n");
}

function buildCalendar(events: SessionRow[]): string {
  const now = icsDate(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Buddy Class//Calendar Feed//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Buddy Class",
    "X-WR-TIMEZONE:America/Sao_Paulo",
  ];

  for (const event of events) {
    const relatedClass = Array.isArray(event.class) ? event.class[0] : event.class;
    const startsAt = new Date(event.starts_at);
    const endsAt = new Date(startsAt.getTime() + event.duration_minutes * 60_000);
    const location = event.meet_url || relatedClass?.meet_url || "";
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + event.id + "@buddyclass",
      "DTSTAMP:" + now,
      "DTSTART:" + icsDate(startsAt),
      "DTEND:" + icsDate(endsAt),
      "SUMMARY:" + escapeIcs("Aula: " + (relatedClass?.name || "Buddy Class")),
      ...(location ? ["URL:" + location] : []),
      "STATUS:" + (event.status === "completed" ? "CONFIRMED" : "CONFIRMED"),
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

Deno.serve(async (request: Request) => {
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET" } });
  }

  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return new Response("Not found", { status: 404 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    ?? Deno.env.get("SUPABASE_SECRET_KEY")
    ?? "";
  if (!supabaseUrl || !serviceKey) {
    return new Response("Calendar feed unavailable", { status: 503 });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const digest = toHex(await crypto.subtle.digest("SHA-256", encoder.encode(token)));
  const { data: tokenRow, error: tokenError } = await admin
    .from("calendar_feed_tokens")
    .select("id,user_id")
    .eq("token_hash", digest)
    .is("revoked_at", null)
    .maybeSingle<FeedToken>();

  if (tokenError || !tokenRow) return new Response("Not found", { status: 404 });

  await admin.from("calendar_feed_tokens").update({ last_used_at: new Date().toISOString() })
    .eq("id", tokenRow.id);

  const { data: profile, error: profileError } = await admin
    .from("profiles").select("role").eq("id", tokenRow.user_id).maybeSingle();
  if (profileError || !profile) return new Response("Not found", { status: 404 });

  const rangeStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const rangeEnd = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  let classIds: string[] | null = null;

  if (profile.role === "student") {
    const { data: studentProfile, error: studentProfileError } = await admin
      .from("student_profiles").select("account_status")
      .eq("profile_id", tokenRow.user_id).maybeSingle();
    if (studentProfileError || studentProfile?.account_status !== "active") {
      return new Response("Not found", { status: 404 });
    }

    const { data: enrollments, error: enrollmentError } = await admin
      .from("enrollments").select("class_id")
      .eq("student_id", tokenRow.user_id)
      .eq("status", "active");
    if (enrollmentError) return new Response("Calendar feed unavailable", { status: 503 });
    classIds = [...new Set((enrollments ?? []).map(item => item.class_id))];
    if (!classIds.length) classIds = [];
  } else if (profile.role !== "admin") {
    return new Response("Not found", { status: 404 });
  }

  let query = admin
    .from("class_sessions")
    .select("id,starts_at,duration_minutes,meet_url,status,class:classes(name,meet_url)")
    .gte("starts_at", rangeStart.toISOString())
    .lte("starts_at", rangeEnd.toISOString())
    .neq("status", "canceled")
    .order("starts_at", { ascending: true })
    .limit(1000);

  if (classIds !== null) {
    if (!classIds.length) {
      return new Response(buildCalendar([]), {
        status: 200,
        headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": 'inline; filename="buddy-class.ics"' },
      });
    }
    query = query.in("class_id", classIds) as typeof query;
  }

  const { data: events, error: eventsError } = await query;
  if (eventsError) return new Response("Calendar feed unavailable", { status: 503 });

  return new Response(buildCalendar((events ?? []) as SessionRow[]), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Content-Disposition": 'inline; filename="buddy-class.ics"',
    },
  });
});
