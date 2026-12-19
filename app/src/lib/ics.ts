/** Builds a calendar file (.ics) for events, so people can add them to Google, Apple or Outlook calendars. */
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
export function ics(events: { id: string; title: string; starts_at: string; venue?: string; description?: string }[]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DEDRO//Events//EN'];
  for (const e of events) {
    const s = new Date(e.starts_at), end = new Date(s.getTime() + 2 * 3600e3);
    lines.push('BEGIN:VEVENT', `UID:${e.id}@dedro`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(s)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(e.title)}`,
      ...(e.venue ? [`LOCATION:${esc(e.venue)}`] : []), ...(e.description ? [`DESCRIPTION:${esc(e.description.slice(0, 500))}`] : []), 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
