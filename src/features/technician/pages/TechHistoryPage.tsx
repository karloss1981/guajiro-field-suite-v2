// @ts-nocheck
// ============================================================================
// TECH HISTORY PAGE — Historial de trabajos por periodo (piloto 9001)
// Pedido de Carlos (2026-12-11): el técnico ve sus trabajos por SEMANA, MES,
// TRIMESTRE, SEMESTRE y AÑO, con buscador, hechos (done) y no hechos
// (notdone). Se monta en TechPortal SOLO tras isPilotTech(tech.id).
// Datos: techHistory.service (routes vivos + archived_routes + motivos).
// ============================================================================
import { useEffect, useMemo, useState } from 'react';
import { C } from '../../../config/theme';
import { fetchTechHistory } from '../services/techHistory.service';

const PAGE_SIZE = 100;

const isoOf = (d: Date) => d.toLocaleDateString('en-CA');

type PeriodKey = 'week' | 'month' | 'quarter' | 'semester' | 'year';

function rangeFor(period: PeriodKey): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to);
  if (period === 'week') from.setDate(from.getDate() - 6);
  if (period === 'month') from.setMonth(from.getMonth() - 1);
  if (period === 'quarter') from.setMonth(from.getMonth() - 3);
  if (period === 'semester') from.setMonth(from.getMonth() - 6);
  if (period === 'year') from.setFullYear(from.getFullYear() - 1);
  return { from: isoOf(from), to: isoOf(to) };
}

const normalize = (value: any) => String(value ?? '').toLowerCase().trim().replace(/\s+/g, ' ');

function statusLabel(status: string, es: boolean) {
  const s = normalize(status);
  if (s === 'done') return es ? 'Completado' : 'Done';
  if (s === 'notdone') return es ? 'No realizado' : 'Not done';
  if (s === 'pending') return es ? 'Pendiente' : 'Pending';
  return String(status || 'pending').toUpperCase();
}

function statusColor(s: string) {
  const n = normalize(s);
  if (n === 'done') return '#00dc85';
  if (n === 'notdone') return '#ff3348';
  if (n === 'pending') return '#ffbe00';
  return '#9d5fff';
}

function TechHistoryPage({ tech, lang }: { tech: any; lang: string }) {
  const es = lang === 'es';
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sourceErrors, setSourceErrors] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const periods: { id: PeriodKey; label: string }[] = [
    { id: 'week', label: es ? 'Semana' : 'Week' },
    { id: 'month', label: es ? 'Mes' : 'Month' },
    { id: 'quarter', label: es ? 'Trimestre' : 'Quarter' },
    { id: 'semester', label: es ? 'Semestre' : 'Semester' },
    { id: 'year', label: es ? 'Año' : 'Year' },
  ];

  useEffect(() => {
    let cancelled = false;
    const { from, to } = rangeFor(period);
    setLoading(true); setError(''); setSourceErrors([]); setVisibleCount(PAGE_SIZE);
    fetchTechHistory(tech.id, from, to)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setSourceErrors(res.sourceErrors);
        if (res.items.length === 0 && res.sourceErrors.length > 0) {
          setError(es ? 'No se pudo cargar el historial.' : 'History could not be loaded.');
        }
      })
      .catch((e: any) => {
        if (cancelled) return;
        console.error('[TechHistoryPage] load failed', e);
        setError(e?.message || (es ? 'No se pudo cargar el historial.' : 'History could not be loaded.'));
        setItems([]);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period, tech.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [query]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return items;
    return items.filter((j: any) => [j.job_id, j.address, j.city, j.type, j.date].map(normalize).join(' | ').includes(q));
  }, [items, query]);

  const doneN = filtered.filter((j: any) => normalize(j.status) === 'done').length;
  const notDoneN = filtered.filter((j: any) => normalize(j.status) === 'notdone').length;
  const pendingN = filtered.filter((j: any) => normalize(j.status) === 'pending').length;
  const earned = filtered
    .filter((j: any) => normalize(j.status) === 'done')
    .reduce((s: number, j: any) => s + (Number(j.pay_total) || 0), 0);

  const visible = filtered.slice(0, visibleCount);

  // Agrupar lo visible por día (los items ya vienen en fecha descendente)
  const groups = useMemo(() => {
    const out: { date: string; jobs: any[] }[] = [];
    visible.forEach((j: any) => {
      const last = out[out.length - 1];
      if (last && last.date === j.date) last.jobs.push(j);
      else out.push({ date: j.date, jobs: [j] });
    });
    return out;
  }, [visible]);

  const dayTitle = (dateISO: string) => {
    const d = new Date(`${dateISO}T12:00:00`);
    if (Number.isNaN(d.getTime())) return dateISO;
    return d.toLocaleDateString(es ? 'es-US' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  const range = rangeFor(period);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ background: C.card, border: '1px solid #162e58', borderRadius: 14, padding: 16 }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: 18, fontWeight: 900, color: C.text, marginBottom: 4 }}>📜 {es ? 'Mi historial de trabajos' : 'My Job History'}</div>
        <div style={{ fontSize: 12, color: C.dim, marginBottom: 14 }}>{es ? 'Tus trabajos hechos y no hechos por periodo. Solo muestra trabajos asignados a tu número de técnico.' : 'Your done and not-done jobs by period. Only jobs assigned to your technician number are shown.'}</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6, marginBottom: 10 }}>
          {periods.map((p) => (
            <button key={p.id} onClick={() => setPeriod(p.id)} style={{ background: period === p.id ? '#0040c0' : '#0e1e3a', border: `1px solid ${period === p.id ? '#00b8f5' : '#162e58'}`, borderRadius: 8, padding: '9px 4px', color: period === p.id ? '#fff' : C.dim, fontSize: 11, fontWeight: 800, cursor: 'pointer' }}>{p.label}</button>
          ))}
        </div>
        <div style={{ fontSize: 11, color: C.dim, marginBottom: 10 }}>📅 {range.from} → {range.to}</div>

        <input value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={es ? 'Buscar por # de trabajo o dirección...' : 'Search by job # or address...'}
          style={{ width: '100%', boxSizing: 'border-box', background: '#0e1e3a', border: '1px solid #162e58', borderRadius: 10, padding: '12px 14px', color: C.text, fontSize: 14, outline: 'none' }} />

        {sourceErrors.length > 0 && <div style={{ marginTop: 10, background: '#ffbe0012', border: '1px solid #ffbe0044', borderRadius: 8, padding: '8px 10px', color: '#ffcf55', fontSize: 10, lineHeight: 1.4 }}>⚠️ {es ? 'Algunas fuentes no respondieron, pero se muestran los datos disponibles.' : 'Some sources did not respond, but available data is shown.'}<br />{sourceErrors.slice(0, 3).join(' · ')}</div>}
        {error && <div style={{ marginTop: 10, color: '#ff6677', fontSize: 12 }}>⚠️ {error}</div>}
      </div>

      {loading && <div style={{ background: C.card, border: '1px solid #162e58', borderRadius: 14, padding: 30, textAlign: 'center', color: C.dim }}>{es ? 'Cargando historial...' : 'Loading history...'}</div>}

      {!loading && filtered.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 8 }}>
          {[
            { l: es ? 'Total' : 'Total', v: filtered.length, c: '#00b8f5' },
            { l: es ? 'Hechos' : 'Done', v: doneN, c: '#00dc85' },
            { l: es ? 'No hechos' : 'Not done', v: notDoneN, c: '#ff3348' },
            { l: es ? 'Pendientes' : 'Pending', v: pendingN, c: '#ffbe00' },
            { l: es ? 'Ganado' : 'Earned', v: `$${earned.toLocaleString()}`, c: '#00dc85' },
          ].map((s) => (
            <div key={s.l} style={{ background: C.card, border: `1px solid ${s.c}44`, borderRadius: 10, padding: 9, textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: s.c }}>{s.v}</div>
              <div style={{ fontSize: 8, color: C.dim }}>{s.l}</div>
            </div>
          ))}
        </div>
      )}

      {!loading && filtered.length === 0 && !error && (
        <div style={{ background: C.card, border: '1px solid #162e58', borderRadius: 14, padding: 30, textAlign: 'center', color: C.dim }}>{es ? 'No se encontraron trabajos en ese periodo.' : 'No jobs found for that period.'}</div>
      )}

      {groups.map((g) => (
        <div key={g.date} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
            <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: 15, fontWeight: 900, color: C.text, textTransform: 'capitalize' }}>{dayTitle(g.date)}</div>
            <div style={{ fontSize: 10, color: C.dim }}>{g.jobs.length} {es ? 'trabajos' : 'jobs'} · ✅ {g.jobs.filter((j: any) => normalize(j.status) === 'done').length} · ❌ {g.jobs.filter((j: any) => normalize(j.status) === 'notdone').length}</div>
          </div>
          {g.jobs.map((job: any, idx: number) => {
            const color = statusColor(job.status);
            return (
              <div key={`${g.date}-${job.job_id}-${idx}`} style={{ background: C.card, border: `1px solid ${color}33`, borderRadius: 12, padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: 15, fontWeight: 900, color: '#00b8f5' }}>#{job.job_id || '—'}</span>
                      <span style={{ background: `${color}22`, border: `1px solid ${color}55`, borderRadius: 20, padding: '1px 8px', fontSize: 10, color, fontWeight: 800 }}>{statusLabel(job.status, es)}</span>
                      {job.type && <span style={{ fontSize: 10, color: C.dim }}>{job.type}</span>}
                    </div>
                    <div style={{ fontSize: 12, color: C.text, fontWeight: 600 }}>{job.address || '—'}{job.city ? `, ${job.city}` : ''}</div>
                    {job.reason && <div style={{ fontSize: 10, color: C.dim, marginTop: 6, background: '#0e1e3a', borderRadius: 7, padding: '5px 8px' }}>⚠️ {job.reason}</div>}
                  </div>
                  {Number(job.pay_total) > 0 && <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: 20, fontWeight: 900, color: '#00dc85' }}>${Number(job.pay_total).toFixed(0)}</div>}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {!loading && filtered.length > visibleCount && (
        <button onClick={() => setVisibleCount((c) => c + PAGE_SIZE)} style={{ width: '100%', background: '#0e1e3a', border: '1px solid #162e58', borderRadius: 10, padding: 12, color: C.accent, fontFamily: "'Barlow Condensed',sans-serif", fontSize: 15, fontWeight: 900, cursor: 'pointer' }}>
          {es ? `Cargar más (${filtered.length - visibleCount} restantes)` : `Load more (${filtered.length - visibleCount} remaining)`}
        </button>
      )}
      {!loading && filtered.length > 0 && <div style={{ fontSize: 12, color: C.dim, textAlign: 'center' }}>{es ? `Mostrando ${visible.length} de ${filtered.length} trabajos` : `Showing ${visible.length} of ${filtered.length} jobs`}</div>}
    </div>
  );
}

export { TechHistoryPage };
