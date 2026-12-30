export interface CreditEntry {
  name: string;
  author?: string;
  source?: string;
  license?: string;
  attribution?: string;
  note?: string;
}

export interface CreditsFile {
  updated?: string;
  note?: string;
  entries: CreditEntry[];
}

export function normalizeCredits(raw: unknown): CreditsFile {
  const data = (raw ?? {}) as Partial<CreditsFile>;
  const entries = Array.isArray(data.entries) ? data.entries.filter((entry) => entry && typeof entry.name === 'string') : [];
  return {
    updated: data.updated,
    note: data.note,
    entries,
  };
}

export async function loadCredits(): Promise<CreditsFile> {
  try {
    const res = await fetch('./assets/td/credits.json');
    if (!res.ok) return { entries: [] };
    return normalizeCredits(await res.json());
  } catch {
    return { entries: [] };
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
}

export function creditsHtml(credits: CreditsFile, labels: { title: string; lead: string; empty: string; back: string }): string {
  const rows = credits.entries.map((entry) => {
    const bits = [entry.author, entry.license, entry.attribution, entry.note].filter(Boolean).map((bit) => escapeHtml(String(bit)));
    const source = entry.source ? `<a href="${escapeHtml(entry.source)}" target="_blank" rel="noreferrer">${escapeHtml(entry.source)}</a>` : '';
    return `<li><b>${escapeHtml(entry.name)}</b>${bits.length ? `<span>${bits.join(' · ')}</span>` : ''}${source}</li>`;
  }).join('');
  return `<div class="screen"><div class="menu-card panel td-credits"><h1 class="title">${escapeHtml(labels.title)}</h1><p>${escapeHtml(credits.note || labels.lead)}</p>${rows ? `<ul>${rows}</ul>` : `<p>${escapeHtml(labels.empty)}</p>`}<button data-act="menu">${escapeHtml(labels.back)}</button></div></div>`;
}
