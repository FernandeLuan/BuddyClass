type CalendarEventExportProps = {
  title: string;
  startsAt: string;
  durationMinutes: number;
  description?: string;
};

function googleCalendarDate(value: Date) {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeCalendarText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function CalendarEventExport({ title, startsAt, durationMinutes, description = "" }: CalendarEventExportProps) {
  const start = new Date(startsAt);
  if (!Number.isFinite(start.getTime())) return null;
  const end = new Date(start.getTime() + Math.max(15, durationMinutes) * 60_000);
  const googleUrl = new URL("https://calendar.google.com/calendar/render");
  googleUrl.searchParams.set("action", "TEMPLATE");
  googleUrl.searchParams.set("text", title);
  googleUrl.searchParams.set("dates", googleCalendarDate(start) + "/" + googleCalendarDate(end));
  if (description) googleUrl.searchParams.set("details", description);

  function downloadIcs() {
    const stamp = googleCalendarDate(new Date());
    const uid = "buddyclass-" + googleCalendarDate(start) + "-" + encodeURIComponent(title) + "@buddyclass";
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Buddy Class//Class Schedule//PT-BR",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + stamp,
      "DTSTART:" + googleCalendarDate(start),
      "DTEND:" + googleCalendarDate(end),
      "SUMMARY:" + escapeCalendarText(title),
      ...(description ? ["DESCRIPTION:" + escapeCalendarText(description)] : []),
      "END:VEVENT",
      "END:VCALENDAR",
    ];
    const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "buddy-class-aula.ics";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <div className="calendar-event-export">
      <a href={googleUrl.toString()} target="_blank" rel="noopener noreferrer">
        <i className="fa-brands fa-google" aria-hidden="true" /> Google Agenda
      </a>
      <button type="button" onClick={downloadIcs}>
        <i className="fa-regular fa-calendar-plus" aria-hidden="true" /> Apple Calendar (.ics)
      </button>
    </div>
  );
}
