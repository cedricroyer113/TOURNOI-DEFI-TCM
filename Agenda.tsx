import type { Match, Player } from './types';
import { fullName } from './format';

/** Liens pour ajouter un match à l'agenda du téléphone (Google Agenda ou fichier .ics pour iPhone / Outlook). */
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function calendarInfo(m: Match, a?: Player, b?: Player) {
  const start = new Date(m.date!);
  const end = new Date(start.getTime() + (m.format === 'timed' ? 60 : 30) * 60000);
  const title = `🎾 Tournoi Défi TCM : ${fullName(a)} – ${fullName(b)}`;
  const details = 'Match du Tournoi Défi TCM. Pense à réserver le terrain si ce n’est pas fait !';
  const place = m.place || 'Tennis Club de Montigny-lès-Cormeilles';
  const google =
    'https://calendar.google.com/calendar/render?action=TEMPLATE' +
    `&text=${encodeURIComponent(title)}&dates=${stamp(start)}/${stamp(end)}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(place)}`;
  const esc = (t: string) => t.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TCM//Tournoi Defi//FR', 'BEGIN:VEVENT',
    `UID:${m.id}@tournoi-defi-tcm`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(details)}`, `LOCATION:${esc(place)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Match dans 2 heures', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return { google, icsUrl: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` };
}
