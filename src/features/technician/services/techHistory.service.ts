// ============================================================================
// TECH HISTORY SERVICE — Historial de trabajos del técnico por periodo
// Pedido de Carlos (2026-12-11): cada técnico ve SUS trabajos (hechos y no
// hechos) por semana / mes / trimestre / semestre / año, con buscador.
//
// Fuentes (Supabase avbhpazpfgnskgvbopce):
//  - `routes`            → filas vivas (día en curso y días aún no archivados)
//  - `archived_routes`   → 1 fila por día con `snapshot` = array JSON de TODOS
//                          los trabajos de ese día (tech_id, job_id, status…)
//  - `not_done_reports`  → motivo (reason) de los not done cuando existe
//
// Regla de deduplicación: si una fecha tiene filas vivas en `routes` para el
// técnico, ese día manda la fuente viva y se ignora el snapshot archivado.
// ============================================================================

import { sb } from '../../../config/supabase';

export interface JobHistoryItem {
  date: string; // YYYY-MM-DD
  job_id: string;
  address: string;
  city: string;
  type: string;
  status: string; // 'done' | 'notdone' | 'pending' | …
  pay_total: number;
  reason?: string | null;
  source: 'live' | 'archive';
}

export interface TechHistoryResult {
  items: JobHistoryItem[]; // orden: fecha descendente
  sourceErrors: string[]; // fuentes que no respondieron (se muestran las demás)
}

const normStatus = (value: any): string => String(value ?? 'pending').toLowerCase().trim() || 'pending';
const normText = (value: any): string => String(value ?? '').trim();

async function safe(label: string, queryPromise: any): Promise<{ label: string; data: any[]; error: any }> {
  try {
    const res = await queryPromise;
    if (res?.error) return { label, data: [], error: res.error };
    return { label, data: res?.data || [], error: null };
  } catch (error: any) {
    return { label, data: [], error };
  }
}

/**
 * Trae el historial unificado de un técnico entre `fromISO` y `toISO`
 * (ambas YYYY-MM-DD, inclusive). Nunca lanza: si una fuente falla, devuelve
 * lo de las demás y anota el error en `sourceErrors`.
 */
export async function fetchTechHistory(
  techId: string | number,
  fromISO: string,
  toISO: string,
): Promise<TechHistoryResult> {
  const tech = String(techId);

  const [liveRes, archiveRes, reportsRes] = await Promise.all([
    safe('routes', sb
      .from('routes')
      .select('date,tech_id,job_id,address,city,type,status,pay_total,reason')
      .eq('tech_id', tech)
      .gte('date', fromISO)
      .lte('date', toISO)
      .order('date', { ascending: false })
      .limit(5000)),
    safe('archived_routes', sb
      .from('archived_routes')
      .select('route_date,snapshot')
      .gte('route_date', fromISO)
      .lte('route_date', toISO)
      .order('route_date', { ascending: false })
      .limit(400)),
    safe('not_done_reports', sb
      .from('not_done_reports')
      .select('date,tech_id,job_id,reason')
      .eq('tech_id', tech)
      .gte('date', fromISO)
      .lte('date', toISO)
      .limit(5000)),
  ]);

  const sourceErrors = [liveRes, archiveRes, reportsRes]
    .filter((r) => r.error)
    .map((r) => `${r.label}: ${r.error?.message || 'failed'}`);

  // Motivos de not done: mapa fecha|trabajo → reason
  const reasonByKey = new Map<string, string>();
  (reportsRes.data || []).forEach((r: any) => {
    const key = `${normText(r.date)}|${normText(r.job_id)}`;
    const reason = normText(r.reason);
    if (key && reason && !reasonByKey.has(key)) reasonByKey.set(key, reason);
  });

  const withReason = (item: JobHistoryItem): JobHistoryItem => {
    if (item.reason) return item;
    const found = reasonByKey.get(`${item.date}|${item.job_id}`);
    return found ? { ...item, reason: found } : item;
  };

  // ── Fuente viva (routes) ──────────────────────────────────────────────────
  const liveItems: JobHistoryItem[] = [];
  const liveDates = new Set<string>();
  (liveRes.data || []).forEach((r: any) => {
    const date = normText(r.date);
    if (!date) return;
    liveDates.add(date);
    liveItems.push(withReason({
      date,
      job_id: normText(r.job_id),
      address: normText(r.address),
      city: normText(r.city),
      type: normText(r.type),
      status: normStatus(r.status),
      pay_total: Number(r.pay_total) || 0,
      reason: normText(r.reason) || null,
      source: 'live',
    }));
  });

  // ── Fuente archivada (archived_routes.snapshot) ───────────────────────────
  const archiveItems: JobHistoryItem[] = [];
  const seenArchive = new Set<string>();
  (archiveRes.data || []).forEach((row: any) => {
    const routeDate = normText(row.route_date);
    if (!routeDate) return;
    const snapshot = Array.isArray(row.snapshot) ? row.snapshot : [];
    snapshot
      .filter((j: any) => String(j?.tech_id ?? '') === tech)
      .forEach((j: any) => {
        // La fecha efectiva del trabajo manda (el snapshot puede archivarse
        // al día siguiente: route_date ≠ fecha real del trabajo).
        const date = normText(j.date) || routeDate;
        if (liveDates.has(date)) return; // ese día manda la fuente viva
        const jobId = normText(j.job_id);
        const key = `${date}|${jobId}|${normStatus(j.status)}`;
        if (seenArchive.has(key)) return;
        seenArchive.add(key);
        archiveItems.push(withReason({
          date,
          job_id: jobId,
          address: normText(j.address),
          city: normText(j.city),
          type: normText(j.type),
          status: normStatus(j.status),
          pay_total: Number(j.pay_total) || 0,
          reason: normText(j.reason) || null,
          source: 'archive',
        }));
      });
  });

  const items = [...liveItems, ...archiveItems].sort(
    (a, b) => b.date.localeCompare(a.date) || a.job_id.localeCompare(b.job_id),
  );

  return { items, sourceErrors };
}
