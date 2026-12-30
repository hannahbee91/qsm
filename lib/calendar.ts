import { Event } from '@prisma/client';
import { getAppConfig } from './config';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsTimestamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

export function generateICS(event: Event): string {
  const { appName } = getAppConfig();
  const dtStamp = formatIcsTimestamp(new Date());
  // Rough 1 hour duration.
  const dtStart = formatIcsTimestamp(event.date);
  const endDate = new Date(event.date.getTime() + 60 * 60 * 1000);
  const dtEnd = formatIcsTimestamp(endDate);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${escapeIcsText(appName)}//Speed Meet//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(event.id)}@qsm`,
    `DTSTAMP:${dtStamp}`,
    `SUMMARY:${escapeIcsText(`${appName}: ${event.title}`)}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
  ];

  if (event.address) {
    lines.push(`LOCATION:${escapeIcsText(event.address)}`);
  }

  const descriptionParts = [`Speed meet event for ${appName}!`];
  if (event.address) {
    descriptionParts.push('', `Location: ${event.address}`);
  }
  lines.push(`DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`);
  lines.push('STATUS:CONFIRMED', 'END:VEVENT', 'END:VCALENDAR');

  return lines.join('\r\n');
}
