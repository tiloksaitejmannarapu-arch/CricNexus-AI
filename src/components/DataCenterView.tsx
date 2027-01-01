import { useEffect, useState } from 'react';
import { RefreshCw, SearchCheck, ExternalLink, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { apiGet, apiPost, fmtNum } from '../lib/api';
import {
  CsvButton,
  ErrorBanner,
  InlineBar,
  LoadingGrid,
  MetricLedger,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface DataCenterReport {
  summary: {
    matches: number;
    deliveries: number;
    players: number;
    teams: number;
    venues: number;
    seasons: number;
    latest_season: number;
    earliest_season: number;
  };
  sources: Array<{
    id: string;
    name: string;
    title: string;
    url: string;
    format: string;
    license: string;
    attribution: string;
    download_date: string;
    source_last_modified: string | null;
    seasons_covered: string;
    match_count: number;
    delivery_count: number;
    available_columns: string[];
    validation_status: string;
    notes: string;
  }>;
  seasons: Array<{
    season: number;
    raw_season_label: string;
    scheduled_matches_ref: number | null;
    matches_count: number;
    deliveries_count: number;
    completed: number;
    start_date: string;
    end_date: string;
    has_final: number;
    champion: string | null;
    runner_up: string | null;
    avg_first_innings: number;
    highest_team_score: number;
    data_status: string;
    missing_notes: string | null;
  }>;
  validationChecks: Array<{
    id: number;
    check_name: string;
    category: string;
    status: string;
    expected_value: string;
    actual_value: string;
    details: string;
  }>;
  logs: Array<{
    id: number;
    run_at: string;
    source_id: string;
    action: string;
    status: string;
    matches_processed: number;
    deliveries_processed: number;
    issues_found: number;
    message: string;
  }>;
  teams: Array<{
    team_id: string;
    canonical_name: string;
    is_active: number;
    first_season: number;
    last_season: number;
    aliases: string[];
    notes: string;
  }>;
  venuesRenamed: Array<{
    canonical_name: string;
    city: string;
    country: string;
    aliases: string[];
    matches_count: number;
  }>;
}

interface UpdateCheckResult {
  checkedAt: string;
  localLastModified: string | null;
  sources: Array<{
    id: string;
    label: string;
    url: string;
    reachable: boolean;
    statusCode: number;
    lastModified: string | null;
    contentLengthBytes: number | null;
    hasNewer: boolean;
  }>;
}

export function DataCenterView({ onDataRefreshed }: { onDataRefreshed: () => void }) {
  const [report, setReport] = useState<DataCenterReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<UpdateCheckResult | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<DataCenterReport>('/api/datacenter')
      .then(setReport)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleCheckUpdates = async () => {
    setChecking(true);
    setRefreshNotice(null);
    try {
      const res = await apiPost<UpdateCheckResult>('/api/datacenter/check-updates', {});
      setCheckResult(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setRefreshNotice(null);
    setError(null);
    try {
      const res = await apiPost<{ matchesImported: number; deliveriesImported: number; seasonsCovered: number; durationMs: number }>(
        '/api/datacenter/refresh',
        {}
      );
      setRefreshNotice(
        `Re-ingested ${fmtNum(res.matchesImported)} matches and ${fmtNum(res.deliveriesImported)} deliveries across ${res.seasonsCovered} seasons in ${(res.durationMs / 1000).toFixed(1)}s.`
      );
      load();
      onDataRefreshed();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) return <LoadingGrid rows={6} />;
  if (error && !report) return <ErrorBanner message={error} onRetry={load} />;
  if (!report) return null;

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Provenance & integrity ledger"
        title="Data Center"
        description="Automatic source discovery, season-by-season coverage verification, schema normalization transparency, and ingestion audit history."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCheckUpdates}
              disabled={checking || refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium text-[#0B1220] bg-white border border-[#CBD2DE] hover:border-[#0B1220] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SearchCheck className="w-3.5 h-3.5" />
              <span>{checking ? 'Checking…' : 'Check updates'}</span>
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || checking}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium text-white bg-[#0B1220] hover:bg-[#192842] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#F2B705] ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Rebuilding…' : 'Rebuild archive'}</span>
            </button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} />}
      {refreshNotice && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-[12px] text-emerald-950 font-medium">
          {refreshNotice}
        </div>
      )}

      {checkResult && (
        <Panel>
          <PanelHeader
            title="Live source discovery probe"
            subtitle={`Checked ${new Date(checkResult.checkedAt).toLocaleString()} · Local archive: ${checkResult.localLastModified || 'Unknown'}`}
          />
          <div className="divide-y divide-[#EEF0F4]">
            {checkResult.sources.map((s) => (
              <div key={s.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-[12px]">
                <div>
                  <div className="font-medium text-[#0B1220]">{s.label}</div>
                  <div className="text-slate-500 font-mono text-[11px]">{s.url}</div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className={s.reachable ? 'text-emerald-700 font-medium' : 'text-[#B91C1C] font-medium'}>
                    {s.reachable ? `HTTP ${s.statusCode} · Reachable` : `Unavailable (${s.statusCode})`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {s.lastModified ? `${s.lastModified}` : ''}
                    {s.contentLengthBytes ? ` · ${(s.contentLengthBytes / (1024 * 1024)).toFixed(2)} MB` : ''}
                    {s.hasNewer ? ' · Update available' : ' · Current'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <MetricLedger
        items={[
          { label: 'Seasons', value: `${report.summary.earliest_season}–${report.summary.latest_season}`, sublabel: `${report.summary.seasons} completed editions`, accent: true },
          { label: 'Matches', value: fmtNum(report.summary.matches), sublabel: 'Deduplicated records' },
          { label: 'Deliveries', value: fmtNum(report.summary.deliveries), sublabel: 'Ball-by-ball rows' },
          { label: 'Canonical players', value: fmtNum(report.summary.players), sublabel: 'Unique Register IDs' },
          { label: 'Clubs / Venues', value: `${report.summary.teams} / ${report.summary.venues}`, sublabel: 'Defunct tracked separately' },
        ]}
      />

      {/* Season-wise Coverage */}
      <Panel>
        <PanelHeader
          title="Season-wise archive coverage"
          subtitle="Verified fixtures, Finals presence, and explicit accounting for matches abandoned prior to play"
          action={
            <CsvButton
              filename="ipl-season-coverage-report.csv"
              rows={report.seasons.map((s) => ({
                season: s.season,
                raw_label: s.raw_season_label,
                scheduled_ref: s.scheduled_matches_ref,
                matches_imported: s.matches_count,
                deliveries: s.deliveries_count,
                champion: s.champion,
                status: s.data_status,
                notes: s.missing_notes,
              }))}
            />
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
              <tr>
                <th className="text-left pl-5 pr-3 py-2.5 font-medium">Season</th>
                <th className="text-right px-3 py-2.5 font-medium w-[110px]">Coverage</th>
                <th className="text-right px-3 py-2.5 font-medium">Deliveries</th>
                <th className="text-left px-3 py-2.5 font-medium">Dates</th>
                <th className="text-left px-3 py-2.5 font-medium">Champion</th>
                <th className="text-left px-3 py-2.5 font-medium">Status</th>
                <th className="text-left pr-5 pl-3 py-2.5 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              {report.seasons.map((s) => (
                <tr key={s.season} className="hover:bg-[#F8F9FB]">
                  <td className="pl-5 pr-3 py-2 font-mono tabular-nums font-semibold text-[#0B1220]">
                    {s.season}
                    {s.raw_season_label !== String(s.season) && (
                      <span className="text-[10px] font-normal text-slate-400 ml-1">({s.raw_season_label})</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="font-mono tabular-nums text-[#0B1220]">
                      {s.matches_count}
                      <span className="text-slate-400">/{s.scheduled_matches_ref ?? s.matches_count}</span>
                    </div>
                    <InlineBar
                      value={s.matches_count}
                      max={s.scheduled_matches_ref ?? s.matches_count}
                      color={s.data_status === 'complete' ? 'bg-emerald-700' : 'bg-[#B88204]'}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">{fmtNum(s.deliveries_count)}</td>
                  <td className="px-3 py-2 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">{s.start_date} → {s.end_date}</td>
                  <td className="px-3 py-2 font-medium text-[#0B1220] whitespace-nowrap">{s.champion || '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-[11.5px]">
                    {s.data_status === 'complete' ? (
                      <span className="text-emerald-700 font-medium">Complete</span>
                    ) : s.data_status === 'complete_with_washouts' ? (
                      <span className="text-[#B88204] font-medium">Washout diff</span>
                    ) : (
                      <span className="text-[#B91C1C] font-medium">Incomplete</span>
                    )}
                  </td>
                  <td className="pr-5 pl-3 py-2 text-slate-500 text-[11px] max-w-[260px]">{s.missing_notes || 'All scheduled fixtures recorded'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Integrity Checks */}
      <Panel>
        <PanelHeader
          title="Automated integrity audits"
          subtitle="Executed programmatically before committing records to the analytics database"
        />
        <div className="divide-y divide-[#EEF0F4]">
          {report.validationChecks.map((c) => (
            <div key={c.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
              <div className="flex items-start gap-2.5">
                {c.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : c.status === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-[#B88204] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#0E7490] shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium text-[#0B1220]">
                    {c.check_name} <span className="font-normal text-slate-400">· {c.category}</span>
                  </div>
                  <p className="text-slate-600 text-[11.5px] mt-0.5">{c.details}</p>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0 pl-6 sm:pl-0">
                <div className="font-semibold text-[#0B1220]">{c.actual_value}</div>
                <div className="text-[10.5px] text-slate-500">Target: {c.expected_value}</div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Provenance & Licensing */}
      <Panel>
        <PanelHeader
          title="Data sources & licensing"
          subtitle="Third-party open archives are attributed explicitly and never represented as official BCCI/IPL feeds"
        />
        <div className="divide-y divide-[#E2E6ED]">
          {report.sources.map((s) => (
            <div key={s.id} className="p-5 space-y-2 text-[12px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-display text-[15px] font-semibold text-[#0B1220]">{s.title}</div>
                  <div className="text-slate-500 mt-0.5">
                    {s.name} · {s.format} · {s.license} · Status: {s.validation_status}
                  </div>
                </div>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#B88204] hover:text-[#926700] font-medium whitespace-nowrap"
                >
                  <span>Source URL</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-slate-600 leading-relaxed">{s.attribution}</p>
              <div className="font-mono text-[11px] text-slate-500">
                {s.seasons_covered} · {fmtNum(s.match_count)} matches · {fmtNum(s.delivery_count)} deliveries · Modified: {s.source_last_modified || 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500">Fields: {s.available_columns.join(', ')}</div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel>
          <PanelHeader title="Normalization registry" subtitle="Original labels remain preserved alongside canonical names" />
          <div className="p-5 space-y-4 text-[12px] max-h-[360px] overflow-y-auto">
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-500">Franchises & identity continuity</div>
              {report.teams.filter((t) => t.aliases.length > 1 || !t.is_active).map((t) => (
                <div key={t.team_id} className="pb-2.5 border-b border-[#EEF0F4]">
                  <div className="font-medium text-[#0B1220]">
                    {t.canonical_name} ({t.first_season}–{t.last_season}){!t.is_active ? ' · Defunct' : ''}
                  </div>
                  <div className="text-slate-500 text-[11.5px] mt-0.5">{t.notes}</div>
                  {t.aliases.length > 1 && <div className="font-mono text-[10.5px] text-slate-600 mt-0.5">Aliases: {t.aliases.join(' → ')}</div>}
                </div>
              ))}
            </div>
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-500">Stadium renames unified</div>
              {report.venuesRenamed.map((v) => (
                <div key={v.canonical_name} className="pb-2.5 border-b border-[#EEF0F4]">
                  <div className="font-medium text-[#0B1220]">{v.canonical_name} ({v.matches_count} m)</div>
                  <div className="font-mono text-[10.5px] text-slate-500">{v.aliases.join(' | ')}</div>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Ingestion audit log" subtitle="Recorded database build and source sync events" />
          <div className="divide-y divide-[#EEF0F4] max-h-[360px] overflow-y-auto">
            {report.logs.map((l) => (
              <div key={l.id} className="px-5 py-3 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#0B1220]">{l.action} · {l.status}</span>
                  <span className="font-mono text-[10.5px] text-slate-500">{new Date(l.run_at).toLocaleString()}</span>
                </div>
                <p className="text-slate-600 text-[11.5px] mt-1">{l.message}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
