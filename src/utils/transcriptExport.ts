import type { ConversationSession } from '../types';
import { getLanguageByCode } from '../data/languages';

function formatSrtTime(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safeMs / 3600000);
  const minutes = Math.floor((safeMs % 3600000) / 60000);
  const seconds = Math.floor((safeMs % 60000) / 1000);
  const millis = safeMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function formatTranscriptPlainText(session: ConversationSession): string {
  const langA = getLanguageByCode(session.languageA).name;
  const langB = getLanguageByCode(session.languageB).name;
  const header = [
    `Parlance Travel Transcript — ${session.title}`,
    `Location: ${session.locationLabel || 'On the road'}`,
    `Languages: ${langA} <-> ${langB}`,
    `Date: ${new Date(session.createdAt).toLocaleString()}`,
    `Turns: ${session.entries.length}`,
    '----------------------------------------',
  ].join('\n');

  const body = session.entries
    .map((entry, index) => {
      const time = new Date(entry.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const speakerLabel =
        entry.speaker === 'you' ? 'Traveler' : entry.speaker === 'partner' ? 'Local Speaker' : 'Sign / Menu';
      const srcName = getLanguageByCode(entry.sourceLanguage).code.toUpperCase();
      const tgtName = getLanguageByCode(entry.targetLanguage).code.toUpperCase();
      return [
        `#${index + 1} [${time}] ${speakerLabel} (${entry.sourceMode})`,
        `  [${srcName}] ${entry.originalText}`,
        `  [${tgtName}] ${entry.translatedText}`,
        entry.pronunciation ? `  Pronunciation: ${entry.pronunciation}` : null,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');

  return `${header}\n\n${body}\n`;
}

export function formatTranscriptMarkdown(session: ConversationSession): string {
  const langA = getLanguageByCode(session.languageA).name;
  const langB = getLanguageByCode(session.languageB).name;
  const lines = [
    `# ${session.title}`,
    '',
    `- **Location:** ${session.locationLabel || 'On the road'}`,
    `- **Languages:** ${langA} ↔ ${langB}`,
    `- **Date:** ${new Date(session.createdAt).toISOString()}`,
    `- **Total Turns:** ${session.entries.length}`,
    '',
    '---',
    '',
  ];

  for (const entry of session.entries) {
    const time = new Date(entry.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const speakerLabel =
      entry.speaker === 'you' ? 'Traveler' : entry.speaker === 'partner' ? 'Local Speaker' : 'Sign / Menu';
    lines.push(`### ${speakerLabel} · ${time} · ${entry.sourceMode}`);
    lines.push(`- **Original (${entry.sourceLanguage}):** ${entry.originalText}`);
    lines.push(`- **Translation (${entry.targetLanguage}):** ${entry.translatedText}`);
    if (entry.pronunciation) {
      lines.push(`- **Pronunciation:** *${entry.pronunciation}*`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function formatTranscriptSRT(session: ConversationSession): string {
  return session.entries
    .map((entry, index) => {
      const startMs = entry.elapsedMs ?? index * 4000;
      const endMs = startMs + 3500;
      return [
        `${index + 1}`,
        `${formatSrtTime(startMs)} --> ${formatSrtTime(endMs)}`,
        entry.originalText,
        entry.translatedText,
        '',
      ].join('\n');
    })
    .join('\n');
}

export function formatTranscriptJSON(session: ConversationSession): string {
  return JSON.stringify(session, null, 2);
}

export function sanitizeExportFilename(title: string, ext: 'txt' | 'md' | 'srt' | 'json'): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'parlance-transcript';
  return `${slug}.${ext}`;
}
