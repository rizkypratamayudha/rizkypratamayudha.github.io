/**
 * Security and formatting helpers for untrusted content (e.g., GitHub Issues, user queries).
 */

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function sanitizeUrl(value: unknown, fallback = '#'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed || trimmed === '#') return fallback;

  // Allow safe hash anchors and root-relative paths
  if (trimmed.startsWith('#') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.href;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

export function sanitizeColor(value: unknown, fallback = '#007acc'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)
    ? trimmed
    : fallback;
}

export function sanitizePhone(value: unknown, fallback = '6282234052425'): string {
  if (typeof value !== 'string') return fallback;
  const digits = value.replace(/[^0-9]/g, '');
  return digits.length >= 6 ? digits : fallback;
}

export function getInitials(name: string, max = 3): string {
  const words = name
    .trim()
    .split(/[\s\-_/·]+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean);
  if (words.length === 0) return 'RP';
  // If first word is already a short acronym like "HRC", keep it crisp.
  if (words[0].length >= 2 && words[0].length <= max && words[0] === words[0].toUpperCase()) {
    return words[0];
  }
  const initials = words
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, max);
  return initials || 'RP';
}

export function cleanIssueValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.toLowerCase() === '_no response_' ? '' : trimmed;
}
