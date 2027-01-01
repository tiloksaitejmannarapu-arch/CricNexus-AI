export interface GlobalFilters {
  seasonFrom: number;
  seasonTo: number;
  team: string;
}

export interface MetaTeam {
  team_id: string;
  canonical_name: string;
  short_name: string;
  primary_color: string;
  is_active: number;
  first_season: number;
  last_season: number;
}

export interface MetaVenue {
  venue_id: number;
  canonical_name: string;
  city: string;
  country: string;
  matches_count: number;
}

export interface MetaData {
  seasons: Array<{
    season: number;
    matches_count: number;
    deliveries_count: number;
    champion: string | null;
    data_status: string;
  }>;
  teams: MetaTeam[];
  venues: MetaVenue[];
  source: {
    name: string;
    url: string;
    license: string;
    download_date: string;
    source_last_modified: string | null;
    seasons_covered: string;
    match_count: number;
    delivery_count: number;
  };
}

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore parse error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export async function apiPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore parse error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString('en-US');
}

export function fmtOvers(legalBalls: number | null | undefined): string {
  if (legalBalls === null || legalBalls === undefined) return '0.0';
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function filterParams(f: GlobalFilters, extra?: Record<string, string | number>): string {
  const p = new URLSearchParams();
  p.set('seasonFrom', String(f.seasonFrom));
  p.set('seasonTo', String(f.seasonTo));
  if (f.team && f.team !== 'ALL') p.set('team', f.team);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined && v !== null && String(v) !== '') p.set(k, String(v));
    }
  }
  return p.toString();
}

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const s = val === null || val === undefined ? '' : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
