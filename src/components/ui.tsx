import { Download, AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { downloadCsv } from '../lib/api';

/**
 * Editorial Sports Intelligence chart color constants
 */
export const CHART = {
  ink: '#0F1F3D',
  ochre: '#B88204',
  ochreBright: '#D99B0E',
  teal: '#0E7490',
  slate: '#64748B',
  slateLight: '#94A3B8',
  crimson: '#B91C1C',
  grid: '#EAEDF2',
  axis: '#CBD2DE',
} as const;

export const AXIS_TICK = {
  fontSize: 10.5,
  fill: '#64748B',
  fontFamily: 'IBM Plex Mono, monospace',
};

export const AXIS_TICK_TEXT = {
  fontSize: 11,
  fill: '#334155',
  fontFamily: 'DM Sans, sans-serif',
};

/**
 * Clean architectural surface sheet — flat, crisp 1px rule, zero drop-shadow bloat.
 */
export function Panel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white border border-[#E2E6ED] ${className}`}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-4 border-b border-[#E2E6ED]">
      <div className="min-w-0">
        <h3 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-[#0B1220] leading-snug">
          {title}
        </h3>
        {subtitle && (
          <p className="text-[12px] text-slate-500 mt-0.5 leading-snug">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Unified editorial page masthead used across analytical modules (except Overview which has the full-bleed hero masthead).
 */
export function PageIntro({
  kicker,
  title,
  description,
  action,
}: {
  kicker: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#CBD2DE]">
      <div className="max-w-2xl">
        <div className="text-[11px] font-medium text-[#B88204] tracking-wide">{kicker}</div>
        <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[#0B1220] leading-[1.15] mt-1">
          {title}
        </h1>
        <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/**
 * Open hairline-ruled KPI ledger strip — replaces repetitive floating SaaS card boxes.
 */
export function MetricLedger({
  items,
}: {
  items: Array<{ label: string; value: string; sublabel?: string; accent?: boolean }>;
}) {
  const colsClass =
    items.length === 5
      ? 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5'
      : items.length === 4
        ? 'grid-cols-2 lg:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3';
  return (
    <div className={`bg-white border border-[#E2E6ED] grid ${colsClass} divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6ED]`}>
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={`px-5 py-4 ${idx >= 2 && items.length === 5 ? 'border-t border-[#E2E6ED] xl:border-t-0' : ''}`}
        >
          <div className="text-[11.5px] font-medium text-slate-500 leading-none">{item.label}</div>
          <div
            className={`font-display text-[26px] sm:text-[28px] font-semibold tabular-nums tracking-[-0.03em] leading-none mt-2.5 ${
              item.accent ? 'text-[#B88204]' : 'text-[#0B1220]'
            }`}
          >
            {item.value}
          </div>
          {item.sublabel && (
            <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-2 truncate">
              {item.sublabel}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * Legacy-compatible single metric block styled as an open top-ruled ledger cell (no rounded card box).
 */
export function MetricTile({
  label,
  value,
  sublabel,
}: {
  label: string;
  value: string;
  sublabel?: string;
}) {
  return (
    <div className="bg-white border-t-2 border-t-[#0B1220] border-x border-b border-[#E2E6ED] px-4 py-3.5">
      <div className="text-[11.5px] font-medium text-slate-500">{label}</div>
      <div className="font-display text-[26px] font-semibold text-[#0B1220] tabular-nums tracking-[-0.03em] leading-none mt-2">
        {value}
      </div>
      {sublabel && <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-2 truncate">{sublabel}</div>}
    </div>
  );
}

/**
 * Inline subtle proportional meter bar inside data tables (Opta / FT journalism hallmark).
 */
export function InlineBar({
  value,
  max,
  color = 'bg-[#0F1F3D]',
  trackClass = 'bg-slate-100',
}: {
  value: number;
  max: number;
  color?: string;
  trackClass?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`h-[3px] w-full ${trackClass} overflow-hidden mt-1`}>
      <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Bespoke crisp hairline chart tooltip matching the editorial sports intelligence design language.
 */
export function EditorialTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string | number;
  formatter?: (val: number | string, name: string) => string;
}) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-[#0B1220] text-white border border-slate-700/80 px-3.5 py-2.5 shadow-xl min-w-[148px]">
      {label !== undefined && (
        <div className="text-[11px] font-mono font-semibold text-[#F2B705] pb-1.5 mb-1.5 border-b border-slate-700/70">
          {label}
        </div>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 text-[11.5px]">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="inline-block w-2 h-2 shrink-0" style={{ backgroundColor: entry.color || '#F2B705' }} />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums font-medium text-white">
              {formatter && entry.value !== undefined
                ? formatter(entry.value, entry.name || '')
                : String(entry.value ?? '—')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CsvButton({
  filename,
  rows,
  label = 'Export CSV',
}: {
  filename: string;
  rows: Array<Record<string, unknown>>;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => downloadCsv(filename, rows)}
      disabled={!rows.length}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium text-[#0B1220] bg-white border border-[#CBD2DE] hover:bg-slate-50 hover:border-[#0B1220] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Download className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

export function LoadingGrid({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-[88px] bg-white border border-[#E2E6ED]" />
      <div className="bg-white border border-[#E2E6ED] p-5 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-6 bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 p-4 bg-red-50/80 border border-red-200 text-red-950">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#B91C1C]" />
        <div>
          <div className="text-[13px] font-semibold">Unable to retrieve records</div>
          <p className="text-[12px] text-red-800 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 text-[11.5px] font-medium bg-white border border-red-300 hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="text-center py-14 px-6">
      <div className="font-display text-sm font-semibold text-[#0B1220]">{title}</div>
      <p className="text-[12px] text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">{description}</p>
    </div>
  );
}

/**
 * Lightweight safe markdown renderer (no raw HTML injection).
 */
export function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const elements: ReactNode[] = [];
  let i = 0;

  const renderInline = (line: string, keyPrefix: string) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, idx) =>
      p.startsWith('**') && p.endsWith('**') ? (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold text-[#0B1220]">
          {p.slice(2, -2)}
        </strong>
      ) : (
        <span key={`${keyPrefix}-${idx}`}>{p}</span>
      )
    );
  };

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw) {
      i++;
      continue;
    }
    if (raw.startsWith('|') && raw.includes('|', 1)) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parsed = tableLines
        .filter((l) => !/^\|\s*[-:]+/.test(l))
        .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
      if (parsed.length > 0) {
        const [head, ...body] = parsed;
        elements.push(
          <div key={`tbl-${i}`} className="overflow-x-auto my-3 border border-[#E2E6ED]">
            <table className="w-full text-[12px]">
              <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED]">
                <tr>
                  {head.map((h, ci) => (
                    <th key={ci} className="text-left px-3 py-2 font-medium text-slate-600 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F4]">
                {body.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((c, ci) => (
                      <td key={ci} className="px-3 py-1.5 text-slate-800 font-mono tabular-nums">
                        {renderInline(c, `c-${ri}-${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }
    if (raw.startsWith('### ')) {
      elements.push(
        <h4 key={`h3-${i}`} className="font-display text-[13.5px] font-semibold text-[#0B1220] mt-3.5 mb-1">
          {renderInline(raw.slice(4), `h3-${i}`)}
        </h4>
      );
      i++;
      continue;
    }
    if (raw.startsWith('## ')) {
      elements.push(
        <h3 key={`h2-${i}`} className="font-display text-[15px] font-semibold text-[#0B1220] mt-4 mb-1">
          {renderInline(raw.slice(3), `h2-${i}`)}
        </h3>
      );
      i++;
      continue;
    }
    if (raw.startsWith('- ') || raw.startsWith('* ')) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} className="space-y-1.5 text-[13.5px] text-slate-700 my-2 pl-4 border-l border-[#CBD2DE]">
          {items.map((it, li) => (
            <li key={li} className="leading-relaxed">{renderInline(it, `li-${i}-${li}`)}</li>
          ))}
        </ul>
      );
      continue;
    }
    elements.push(
      <p key={`p-${i}`} className="text-[13.5px] text-slate-700 leading-[1.65] my-1.5">
        {renderInline(raw, `p-${i}`)}
      </p>
    );
    i++;
  }
  return <div className="space-y-0.5">{elements}</div>;
}
