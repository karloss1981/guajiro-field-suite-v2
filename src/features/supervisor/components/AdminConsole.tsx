// ============================================================================
// ADMIN CONSOLE — Técnicos & Roles (V26.2)
// Página dentro de Herramientas, visible SOLO para Super Admin.
// Pestaña Técnicos: CRUD sobre tabla `technicians`.
//   - Agregar, editar (name, region, active, specialties, pin), buscar.
//   - "Borrar" = desactivar (active=false, recuperable) por defecto.
//   - Borrado PERMANENTE = paso extra con confirmación por frase.
// Pestaña Trabajos: buscar en `routes` por número de trabajo o técnico,
//   mover un trabajo a otro técnico y borrar de uno en uno con confirmación
//   por frase (mismo patrón que la pestaña Técnicos).
// Pestaña Roles: pendiente de confirmar esquema (roles / user_roles).
// Archivo autónomo. NO toca ningún otro componente.
// ============================================================================
import { useEffect, useMemo, useState, useCallback } from 'react';
import { sb } from '../../../config/supabase';
import { isSuperAdminSession } from '../../../services/superAdminAuth.service';

const C = {
  bg: '#0b1830', card: '#0e1e3a', border: '#162e58', text: '#e6eefc',
  dim: '#8aa0c8', cyan: '#00b8f5', green: '#00dc85', red: '#ff3348',
  amber: '#ffbe00', purple: '#9d5fff', orange: '#ff6a1a',
};

const DELETE_PHRASE = 'BORRAR PERMANENTE';

type Tech = {
  id: string; name: string; pin?: string | null; region?: string | null;
  active?: boolean | null; specialties?: string[] | null;
  gps_consent?: boolean | null;
};

function Btn({ onClick, children, color = C.cyan, disabled = false, small = false }: any) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      background: color + '22', border: '1px solid ' + color, borderRadius: 9,
      padding: small ? '5px 10px' : '9px 14px', color, fontWeight: 700,
      fontSize: small ? 11 : 12, cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1,
    }}>{children}</button>
  );
}

const inputStyle: any = {
  background: C.bg, border: '1px solid ' + C.border, borderRadius: 8,
  padding: '8px 10px', color: C.text, fontSize: 13, width: '100%', boxSizing: 'border-box',
};

// ---------------------------------------------------------------------------
// Pestaña TÉCNICOS — PILOTO 9001 — Super Admin v2
// Todo pasa por funciones gfs_sa_* en la base, que exigen Super Admin.
//   - Agregar / editar (nombre, región, especialidades).
//   - PIN: se guarda como hash, el mismo que usa el login del técnico.
//   - Desactivar / reactivar (recuperable). Borrar solo si NO tiene trabajos.
// ---------------------------------------------------------------------------
type SaTech = {
  id: string; name: string; region: string | null; active: boolean;
  specialties: string[] | null; gps_consent: boolean; has_pin: boolean; total_jobs: number;
};

function saErr(es: boolean, error: any) {
  const m = String(error?.message || error || '');
  if (/solo_super_admin/.test(m)) return es ? 'Solo Super Admin con sesión de correo.' : 'Super Admin email session required.';
  if (/does not exist|Could not find the function|PGRST202/i.test(m)) return es ? 'Falta correr el SQL del paquete Super Admin en Supabase.' : 'Run the Super Admin SQL package in Supabase first.';
  return (es ? 'Error: ' : 'Error: ') + m;
}

function TechniciansTab({ lang }: { lang: string }) {
  const es = lang === 'es';
  const [rows, setRows] = useState<SaTech[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [form, setForm] = useState<{ id: string; name: string; region: string; specialties: string; pin: string } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [msg, setMsg] = useState('');
  const [pinFor, setPinFor] = useState<SaTech | null>(null);
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<SaTech | null>(null);
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 4500); };

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await sb.rpc('gfs_sa_techs_list');
    if (error) { flash(saErr(es, error)); setRows([]); }
    else setRows((data as SaTech[]) || []);
    setLoading(false);
  }, [es]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter(r => {
      if (!showInactive && r.active === false) return false;
      if (!term) return true;
      return [r.id, r.name, r.region, (r.specialties || []).join(' ')]
        .some(v => String(v || '').toLowerCase().includes(term));
    });
  }, [rows, search, showInactive]);

  const save = async () => {
    if (!form) return;
    if (isNew && form.pin && !/^\d{4}$/.test(form.pin)) { flash(es ? 'El PIN debe ser de 4 dígitos.' : 'PIN must be 4 digits.'); return; }
    setBusy(true);
    const specialties = form.specialties.split(',').map(s => s.trim()).filter(Boolean);
    const { data, error } = await sb.rpc('gfs_sa_tech_save', {
      p_id: form.id.trim(), p_name: form.name.trim(), p_region: form.region,
      p_specialties: specialties, p_is_new: isNew,
    });
    if (error || !data?.ok) { setBusy(false); flash(error ? saErr(es, error) : String(data?.error || 'Error')); return; }
    if (isNew && form.pin) {
      const r = await sb.rpc('gfs_sa_reset_tech_pin', { p_id: form.id.trim(), p_new_pin: form.pin });
      if (r.error || !r.data?.ok) { setBusy(false); flash((es ? 'Técnico creado, pero el PIN no se guardó: ' : 'Created, but PIN not saved: ') + (r.error ? saErr(es, r.error) : r.data?.error)); load(); setForm(null); return; }
    }
    setBusy(false);
    flash(isNew ? (es ? 'Técnico agregado.' : 'Technician added.') : (es ? 'Cambios guardados.' : 'Changes saved.'));
    setForm(null); setIsNew(false); load();
  };

  const setActive = async (t: SaTech, active: boolean) => {
    setBusy(true);
    const { data, error } = await sb.rpc('gfs_sa_tech_set_active', { p_id: t.id, p_active: active });
    setBusy(false);
    if (error || !data?.ok) { flash(error ? saErr(es, error) : String(data?.error || 'Error')); return; }
    flash(active ? (es ? 'Técnico reactivado.' : 'Technician reactivated.') : (es ? 'Técnico desactivado (recuperable).' : 'Technician deactivated (recoverable).'));
    load();
  };

  const resetPin = async () => {
    if (!pinFor) return;
    if (!/^\d{4}$/.test(pin1)) { flash(es ? 'El PIN debe ser de 4 dígitos.' : 'PIN must be 4 digits.'); return; }
    if (pin1 !== pin2) { flash(es ? 'Los dos PIN no coinciden.' : 'PINs do not match.'); return; }
    setBusy(true);
    const { data, error } = await sb.rpc('gfs_sa_reset_tech_pin', { p_id: pinFor.id, p_new_pin: pin1 });
    setBusy(false);
    if (error || !data?.ok) { flash(error ? saErr(es, error) : String(data?.error || 'Error')); return; }
    flash((es ? 'PIN nuevo guardado para ' : 'New PIN saved for ') + pinFor.name + '.');
    setPinFor(null); setPin1(''); setPin2(''); load();
  };

  const deletePermanent = async () => {
    if (!confirmDelete) return;
    if (phrase.trim() !== DELETE_PHRASE) { flash(es ? 'Frase incorrecta.' : 'Wrong phrase.'); return; }
    setBusy(true);
    const { data, error } = await sb.rpc('gfs_sa_tech_delete', { p_id: confirmDelete.id, p_phrase: phrase.trim() });
    setBusy(false);
    if (error || !data?.ok) { flash(error ? saErr(es, error) : String(data?.error || 'Error')); return; }
    flash(es ? 'Técnico borrado permanentemente.' : 'Technician permanently deleted.');
    setConfirmDelete(null); setPhrase(''); load();
  };

  const th = { padding: 8, borderBottom: '1px solid ' + C.border } as any;
  const pinInput = (v: string, set: (s: string) => void, ph: string) => (
    <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={v}
      onChange={e => set(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={ph}
      style={{ ...inputStyle, maxWidth: 120 }} />
  );

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder={es ? 'Buscar por ID, nombre, región…' : 'Search by ID, name, region…'}
          style={{ ...inputStyle, maxWidth: 320 }} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: C.dim, fontSize: 12, cursor: 'pointer' }}>
          <input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} />
          {es ? 'Ver inactivos' : 'Show inactive'}
        </label>
        <div style={{ flex: 1 }} />
        <Btn onClick={load} color={C.dim}>{loading ? '…' : (es ? '↻ Actualizar' : '↻ Refresh')}</Btn>
        <Btn onClick={() => { setForm({ id: '', name: '', region: 'miami', specialties: '', pin: '' }); setIsNew(true); }} color={C.green}>+ {es ? 'Agregar técnico' : 'Add technician'}</Btn>
      </div>

      {msg && <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 9, padding: '8px 12px', color: C.text, fontSize: 12, marginBottom: 10 }}>{msg}</div>}

      {form && (
        <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ fontWeight: 800, color: C.cyan, marginBottom: 10 }}>
            {isNew ? (es ? 'Nuevo técnico' : 'New technician') : (es ? 'Editar ' : 'Edit ') + form.id}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>ID (4 {es ? 'dígitos' : 'digits'}) {isNew ? '' : (es ? '(no editable)' : '(locked)')}</div>
              <input value={form.id} disabled={!isNew} inputMode="numeric" maxLength={4}
                onChange={e => setForm({ ...form, id: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                style={{ ...inputStyle, opacity: isNew ? 1 : 0.6 }} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Nombre' : 'Name'}</div>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Región' : 'Region'}</div>
              <select value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} style={inputStyle}>
                <option value="miami">miami</option>
                <option value="swfl">swfl</option>
                <option value="broward">broward</option>
              </select>
            </div>
            {isNew && (
              <div>
                <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'PIN inicial (4 dígitos; sin PIN no puede entrar)' : 'Initial PIN (4 digits)'}</div>
                {pinInput(form.pin, v => setForm({ ...form, pin: v }), '••••')}
              </div>
            )}
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Especialidades (separadas por coma)' : 'Specialties (comma-separated)'}</div>
              <input value={form.specialties} onChange={e => setForm({ ...form, specialties: e.target.value })} style={inputStyle} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Btn onClick={save} color={C.green} disabled={busy}>{es ? 'Guardar' : 'Save'}</Btn>
            <Btn onClick={() => { setForm(null); setIsNew(false); }} color={C.dim}>{es ? 'Cancelar' : 'Cancel'}</Btn>
          </div>
        </div>
      )}

      {pinFor && (
        <div style={{ background: C.card, border: '1px solid ' + C.amber + '77', borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ fontWeight: 800, color: C.amber, marginBottom: 8 }}>🔑 {es ? 'PIN nuevo para ' : 'New PIN for '}{pinFor.name} ({pinFor.id})</div>
          <div style={{ color: C.dim, fontSize: 12, marginBottom: 10 }}>
            {es ? 'Escríbelo dos veces. Se guarda cifrado; el PIN anterior deja de servir.' : 'Type it twice. Stored hashed; the old PIN stops working.'}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {pinInput(pin1, setPin1, es ? 'PIN' : 'PIN')}
            {pinInput(pin2, setPin2, es ? 'Repetir' : 'Repeat')}
            <Btn onClick={resetPin} color={C.amber} disabled={busy}>{es ? 'Guardar PIN' : 'Save PIN'}</Btn>
            <Btn onClick={() => { setPinFor(null); setPin1(''); setPin2(''); }} color={C.dim}>{es ? 'Cancelar' : 'Cancel'}</Btn>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Cargando…' : 'Loading…'}</div>
      ) : visible.length === 0 ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'No hay técnicos.' : 'No technicians.'}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ color: C.dim, textAlign: 'left' }}>
                <th style={th}>ID</th>
                <th style={th}>{es ? 'Nombre' : 'Name'}</th>
                <th style={th}>{es ? 'Región' : 'Region'}</th>
                <th style={th}>{es ? 'Estado' : 'Status'}</th>
                <th style={th}>PIN</th>
                <th style={th}>GPS</th>
                <th style={th}>{es ? 'Trabajos' : 'Jobs'}</th>
                <th style={th}></th>
              </tr>
            </thead>
            <tbody>
              {visible.map(r => (
                <tr key={r.id} style={{ borderBottom: '1px solid ' + C.border + '55', opacity: r.active === false ? 0.55 : 1 }}>
                  <td style={{ padding: 8, color: C.cyan, fontWeight: 700 }}>{r.id}</td>
                  <td style={{ padding: 8, color: C.text }}>{r.name}</td>
                  <td style={{ padding: 8, color: C.dim }}>{r.region || '—'}</td>
                  <td style={{ padding: 8 }}>
                    <span style={{ color: r.active === false ? C.red : C.green, fontWeight: 700, fontSize: 11 }}>
                      {r.active === false ? (es ? 'Inactivo' : 'Inactive') : (es ? 'Activo' : 'Active')}
                    </span>
                  </td>
                  <td style={{ padding: 8, color: r.has_pin ? C.green : C.amber, fontSize: 11, fontWeight: 700 }}>{r.has_pin ? (es ? 'Sí' : 'Yes') : (es ? 'Sin PIN' : 'No PIN')}</td>
                  <td style={{ padding: 8, color: r.gps_consent ? C.green : C.dim, fontSize: 11 }}>{r.gps_consent ? '✓' : '—'}</td>
                  <td style={{ padding: 8, color: C.dim }}>{r.total_jobs}</td>
                  <td style={{ padding: 8, whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <Btn small onClick={() => { setForm({ id: r.id, name: r.name || '', region: r.region || 'miami', specialties: (r.specialties || []).join(', '), pin: '' }); setIsNew(false); }} color={C.cyan}>{es ? 'Editar' : 'Edit'}</Btn>
                      <Btn small onClick={() => { setPinFor(r); setPin1(''); setPin2(''); }} color={C.amber}>{es ? 'PIN' : 'PIN'}</Btn>
                      {r.active !== false
                        ? <Btn small onClick={() => setActive(r, false)} color={C.amber} disabled={busy}>{es ? 'Desactivar' : 'Deactivate'}</Btn>
                        : <Btn small onClick={() => setActive(r, true)} color={C.green} disabled={busy}>{es ? 'Reactivar' : 'Reactivate'}</Btn>}
                      {r.total_jobs === 0 && <Btn small onClick={() => { setConfirmDelete(r); setPhrase(''); }} color={C.red}>{es ? 'Borrar' : 'Delete'}</Btn>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ color: C.dim, fontSize: 11, marginTop: 8 }}>
            {es ? 'Borrar solo aparece si el técnico no tiene ningún trabajo guardado. Si tiene trabajos, desactívalo: deja de poder entrar y su historial queda.' : 'Delete only shows when the technician has no saved jobs. Otherwise deactivate.'}
          </div>
        </div>
      )}

      {confirmDelete && (
        <div style={{ position: 'fixed', inset: 0, background: '#000a', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16 }}>
          <div style={{ background: C.card, border: '1px solid ' + C.red, borderRadius: 14, padding: 20, maxWidth: 420, width: '100%' }}>
            <div style={{ fontWeight: 900, color: C.red, fontSize: 16, marginBottom: 8 }}>⚠️ {es ? 'Borrado permanente' : 'Permanent delete'}</div>
            <div style={{ color: C.text, fontSize: 13, marginBottom: 10 }}>
              {confirmDelete.id} · {confirmDelete.name}
            </div>
            <div style={{ color: C.dim, fontSize: 12, marginBottom: 6 }}>
              {es ? 'Escribe exactamente:' : 'Type exactly:'} <b style={{ color: C.red }}>{DELETE_PHRASE}</b>
            </div>
            <input value={phrase} onChange={e => setPhrase(e.target.value)} style={inputStyle} />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <Btn onClick={deletePermanent} color={C.red} disabled={busy || phrase.trim() !== DELETE_PHRASE}>{es ? 'Borrar permanentemente' : 'Delete permanently'}</Btn>
              <Btn onClick={() => { setConfirmDelete(null); setPhrase(''); }} color={C.dim}>{es ? 'Cancelar' : 'Cancel'}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña TRABAJOS — buscar, mover y borrar trabajos (tabla `routes`)
// ---------------------------------------------------------------------------
type RouteJob = {
  id: string; date?: string | null; tech_id?: string | null; job_id?: string | null;
  address?: string | null; city?: string | null; zip?: string | null;
  status?: string | null; region?: string | null;
};

function JobsTab({ lang }: { lang: string }) {
  const es = lang === 'es';
  const [term, setTerm] = useState('');
  const [rows, setRows] = useState<RouteJob[]>([]);
  const [techs, setTechs] = useState<Tech[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [moveTo, setMoveTo] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<RouteJob | null>(null);
  const [phrase, setPhrase] = useState('');

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3500); };

  useEffect(() => {
    (async () => {
      try {
        const { data } = await sb.from('technicians').select('id,name,region,active').order('id');
        setTechs((data as Tech[]) || []);
      } catch { /* noop */ }
    })();
  }, []);

  const techName = (id?: string | null) => {
    const t = techs.find(x => x.id === id);
    return t ? `${t.id} — ${t.name}` : (id || '—');
  };

  const search = async () => {
    // Sin comas ni paréntesis: van dentro de un filtro .or() de PostgREST.
    const q = term.trim().replace(/[,()]/g, '');
    if (!q) { flash(es ? 'Escribe un número de trabajo o un técnico (ID o nombre).' : 'Type a job number or a technician (ID or name).'); return; }
    setLoading(true); setSearched(true);
    try {
      const nameMatches = techs
        .filter(t => (t.name || '').toLowerCase().includes(q.toLowerCase()))
        .map(t => t.id);
      const ors = [`job_id.ilike.%${q}%`, `tech_id.ilike.%${q}%`];
      if (nameMatches.length) ors.push(`tech_id.in.(${nameMatches.join(',')})`);
      const { data, error } = await sb.from('routes')
        .select('id,date,tech_id,job_id,address,city,zip,status,region')
        .or(ors.join(','))
        .order('date', { ascending: false })
        .limit(200);
      if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); setRows([]); }
      else setRows((data as RouteJob[]) || []);
    } catch (e: any) { flash((es ? 'Error: ' : 'Error: ') + (e?.message || e)); setRows([]); }
    setLoading(false);
  };

  // Mover un trabajo a otro técnico (update del tech asignado)
  const move = async (job: RouteJob) => {
    const target = moveTo[job.id];
    if (!target || target === job.tech_id) return;
    try {
      const { error } = await sb.from('routes').update({ tech_id: target }).eq('id', job.id);
      if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); return; }
      flash(es ? `Trabajo #${job.job_id} movido a ${techName(target)}.` : `Job #${job.job_id} moved to ${techName(target)}.`);
      setRows(rs => rs.map(r => (r.id === job.id ? { ...r, tech_id: target } : r)));
    } catch (e: any) { flash((es ? 'Error: ' : 'Error: ') + (e?.message || e)); }
  };

  // Borrado PERMANENTE de un trabajo (con frase, mismo patrón que Técnicos)
  const deleteJob = async () => {
    if (!confirmDelete) return;
    if (phrase.trim() !== DELETE_PHRASE) { flash(es ? 'Frase incorrecta.' : 'Wrong phrase.'); return; }
    try {
      const { error } = await sb.from('routes').delete().eq('id', confirmDelete.id);
      if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); return; }
      flash(es ? 'Trabajo borrado permanentemente.' : 'Job permanently deleted.');
      setRows(rs => rs.filter(r => r.id !== confirmDelete.id));
      setConfirmDelete(null); setPhrase('');
    } catch (e: any) { flash((es ? 'Error: ' : 'Error: ') + (e?.message || e)); }
  };

  const statusColor = (s?: string | null) => (s === 'done' ? C.green : s === 'notdone' ? C.red : C.amber);
  const statusLabel = (s?: string | null) =>
    s === 'done' ? (es ? 'Hecho' : 'Done') : s === 'notdone' ? (es ? 'No hecho' : 'Not done') : (es ? 'Pendiente' : 'Pending');

  return (
    <div>
      {/* Buscador */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={term} onChange={e => setTerm(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') search(); }}
          placeholder={es ? 'Buscar por # de trabajo o técnico (ID o nombre)…' : 'Search by job # or technician (ID or name)…'}
          style={{ ...inputStyle, maxWidth: 360 }} />
        <Btn onClick={search} color={C.cyan}>{loading ? '…' : (es ? '🔍 Buscar' : '🔍 Search')}</Btn>
        {searched && !loading && (
          <span style={{ color: C.dim, fontSize: 12 }}>
            {rows.length} {es ? 'resultado(s)' : 'result(s)'}
          </span>
        )}
      </div>

      {msg && <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 9, padding: '8px 12px', color: C.text, fontSize: 12, marginBottom: 10 }}>{msg}</div>}

      {/* Tabla de resultados */}
      {loading ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Buscando…' : 'Searching…'}</div>
      ) : !searched ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Busca un trabajo por su número o por el técnico asignado.' : 'Search for a job by its number or by the assigned technician.'}</div>
      ) : rows.length === 0 ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Sin resultados.' : 'No results.'}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ color: C.dim, textAlign: 'left' }}>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Fecha' : 'Date'}</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>Job</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Dirección' : 'Address'}</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Técnico' : 'Technician'}</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Estado' : 'Status'}</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Mover a' : 'Move to'}</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Acciones' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} style={{ borderBottom: '1px solid ' + C.border + '55' }}>
                  <td style={{ padding: 8, color: C.dim, whiteSpace: 'nowrap' }}>{r.date || '—'}</td>
                  <td style={{ padding: 8, color: C.purple, fontWeight: 700 }}>#{r.job_id}</td>
                  <td style={{ padding: 8, color: C.text }}>{r.address || '—'}{r.city ? `, ${r.city}` : ''} {r.zip || ''}</td>
                  <td style={{ padding: 8, color: C.text, whiteSpace: 'nowrap' }}>{techName(r.tech_id)}</td>
                  <td style={{ padding: 8 }}>
                    <span style={{ color: statusColor(r.status), fontSize: 12, fontWeight: 700 }}>{statusLabel(r.status)}</span>
                  </td>
                  <td style={{ padding: 8 }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <select value={moveTo[r.id] || ''} onChange={e => setMoveTo(m => ({ ...m, [r.id]: e.target.value }))}
                        style={{ ...inputStyle, maxWidth: 190 }}>
                        <option value="">{es ? '— Técnico —' : '— Technician —'}</option>
                        {techs.filter(t => t.active !== false && t.id !== r.tech_id)
                          .map(t => <option key={t.id} value={t.id}>{t.id} — {t.name}</option>)}
                      </select>
                      <Btn small onClick={() => move(r)} color={C.green} disabled={!moveTo[r.id]}>{es ? 'Mover' : 'Move'}</Btn>
                    </div>
                  </td>
                  <td style={{ padding: 8 }}>
                    <Btn small onClick={() => { setConfirmDelete(r); setPhrase(''); }} color={C.red}>{es ? 'Borrar' : 'Delete'}</Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de borrado permanente (mismo patrón visual que Técnicos) */}
      {confirmDelete && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.85)', zIndex: 950, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}>
          <div style={{ width: '100%', maxWidth: 460, background: C.bg, border: '1px solid ' + C.red, borderRadius: 16, padding: 22 }}>
            <div style={{ fontSize: 20, fontWeight: 900, color: C.red, marginBottom: 8 }}>⚠️ {es ? 'Borrado permanente' : 'Permanent delete'}</div>
            <div style={{ color: C.text, fontSize: 13, marginBottom: 6 }}>
              {es ? 'Vas a borrar de forma PERMANENTE el trabajo ' : 'You are about to PERMANENTLY delete job '}
              <b>#{confirmDelete.job_id}</b> — {confirmDelete.address || ''} ({techName(confirmDelete.tech_id)}, {confirmDelete.date || ''}).{' '}
              {es ? 'Esto no se puede deshacer.' : 'This cannot be undone.'}
            </div>
            <div style={{ color: C.dim, fontSize: 12, marginBottom: 10 }}>
              {es ? 'Para borrar de verdad, escribe:' : 'To truly delete, type:'} <b style={{ color: C.amber }}>{DELETE_PHRASE}</b>
            </div>
            <input value={phrase} onChange={e => setPhrase(e.target.value)} placeholder={DELETE_PHRASE} style={{ ...inputStyle, marginBottom: 12 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <Btn onClick={deleteJob} color={C.red} disabled={phrase.trim() !== DELETE_PHRASE}>{es ? 'Borrar permanentemente' : 'Delete permanently'}</Btn>
              <Btn onClick={() => { setConfirmDelete(null); setPhrase(''); }} color={C.dim}>{es ? 'Cancelar' : 'Cancel'}</Btn>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña ROLES (placeholder — se activa al confirmar esquema)
// ---------------------------------------------------------------------------
type RoleDef = { id: string; name: string; label: string };
type UserProfile = { id: string; email: string };
type UserRole = { id: string; user_id: string; role_id: string };

function RolesTab({ lang }: { lang: string }) {
  const es = lang === 'es';
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [assignments, setAssignments] = useState<UserRole[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string>(''); // user_id en proceso

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3500); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [u, r, ur] = await Promise.all([
        sb.from('user_profiles').select('id,email').order('email'),
        sb.from('roles').select('id,name,label').order('name'),
        sb.from('user_roles').select('id,user_id,role_id'),
      ]);
      setUsers((u.data as UserProfile[]) || []);
      setRoles((r.data as RoleDef[]) || []);
      setAssignments((ur.data as UserRole[]) || []);
    } catch { /* noop */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // rol actual de un usuario (primero encontrado)
  const roleOf = (userId: string) => {
    const a = assignments.find(x => x.user_id === userId);
    if (!a) return null;
    return roles.find(r => r.id === a.role_id) || null;
  };

  // Asignar rol: borra los previos del usuario, inserta el nuevo (un rol por usuario)
  const assign = async (userId: string, roleId: string) => {
    setBusy(userId);
    try {
      await sb.from('user_roles').delete().eq('user_id', userId);
      if (roleId) {
        const { error } = await sb.from('user_roles').insert({ user_id: userId, role_id: roleId });
        if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); setBusy(''); return; }
      }
      flash(es ? 'Rol actualizado.' : 'Role updated.');
      await load();
    } catch (e: any) { flash((es ? 'Error: ' : 'Error: ') + (e?.message || e)); }
    setBusy('');
  };

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter(u => (u.email || '').toLowerCase().includes(term));
  }, [users, search]);

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder={es ? 'Buscar por email…' : 'Search by email…'}
          style={{ ...inputStyle, maxWidth: 320 }} />
        <div style={{ flex: 1 }} />
        <Btn onClick={load} color={C.dim}>{loading ? '…' : (es ? '↻ Actualizar' : '↻ Refresh')}</Btn>
      </div>

      {msg && <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 9, padding: '8px 12px', color: C.text, fontSize: 12, marginBottom: 10 }}>{msg}</div>}

      <div style={{ color: C.dim, fontSize: 11, marginBottom: 10 }}>
        {es ? 'Un rol por usuario. Cambiar el rol reemplaza el anterior.' : 'One role per user. Changing the role replaces the previous one.'}
      </div>

      {loading ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Cargando…' : 'Loading…'}</div>
      ) : visible.length === 0 ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'No hay usuarios.' : 'No users.'}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ color: C.dim, textAlign: 'left' }}>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>Email</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Rol actual' : 'Current role'}</th>
                <th style={{ padding: 8, borderBottom: '1px solid ' + C.border }}>{es ? 'Asignar rol' : 'Assign role'}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(u => {
                const current = roleOf(u.id);
                return (
                  <tr key={u.id} style={{ borderBottom: '1px solid ' + C.border + '55' }}>
                    <td style={{ padding: 8, color: C.text }}>{u.email}</td>
                    <td style={{ padding: 8 }}>
                      <span style={{ color: current ? C.green : C.dim, fontWeight: 700, fontSize: 12 }}>
                        {current ? current.label : (es ? 'Sin rol' : 'No role')}
                      </span>
                    </td>
                    <td style={{ padding: 8 }}>
                      <select value={current?.id || ''} disabled={busy === u.id}
                        onChange={e => assign(u.id, e.target.value)}
                        style={{ ...inputStyle, maxWidth: 200, opacity: busy === u.id ? 0.5 : 1 }}>
                        <option value="">{es ? '— Sin rol —' : '— No role —'}</option>
                        {roles.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña USUARIOS (correo) — PILOTO 9001 — Super Admin v2
// Lista de cuentas con correo, perfil (rol), datos y estado.
// Crear cuenta y activar/desactivar van por la función gfs-sa-create-user,
// que revisa en el servidor que quien llama es Super Admin. La llave secreta
// vive solo en el servidor; aquí no hay ninguna.
// ---------------------------------------------------------------------------
type SaUser = {
  user_id: string; email: string; display_name: string | null; role: string | null;
  region: string | null; technician_id: string | null; active: boolean;
  last_sign_in_at: string | null; created_at: string | null;
};

const SA_ROLES: { id: string; es: string; en: string }[] = [
  { id: 'super_admin', es: 'Super Admin', en: 'Super Admin' },
  { id: 'admin', es: 'Admin', en: 'Admin' },
  { id: 'supervisor', es: 'Supervisor', en: 'Supervisor' },
  { id: 'viewer', es: 'Solo lectura', en: 'Read only' },
  { id: 'technician', es: 'Técnico', en: 'Technician' },
];

function saRoleLabel(es: boolean, r?: string | null) {
  const f = SA_ROLES.find(x => x.id === r);
  return f ? (es ? f.es : f.en) : (r || (es ? 'Sin perfil' : 'No role'));
}

function saTempPassword() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const buf = new Uint32Array(14);
  crypto.getRandomValues(buf);
  return Array.from(buf, n => abc[n % abc.length]).join('');
}

function saWhen(es: boolean, iso?: string | null) {
  if (!iso) return es ? 'Nunca' : 'Never';
  try {
    return new Date(iso).toLocaleString(es ? 'es-US' : 'en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch { return iso; }
}

async function saEdge(body: any) {
  const { data, error } = await sb.functions.invoke('gfs-sa-create-user', { body });
  if (error) {
    let detail = '';
    try { const ctx: any = (error as any).context; if (ctx?.json) { const j = await ctx.json(); detail = j?.error || ''; } } catch { /* noop */ }
    throw new Error(detail || error.message || 'Error');
  }
  if (!data?.ok) throw new Error(data?.error || 'Error');
  return data;
}

function UsersTab({ lang, myEmail }: { lang: string; myEmail?: string }) {
  const es = lang === 'es';
  const [rows, setRows] = useState<SaUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [edit, setEdit] = useState<{ user_id: string; display_name: string; region: string; technician_id: string } | null>(null);
  const [creating, setCreating] = useState<{ email: string; display_name: string; role: string; region: string; technician_id: string } | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 5000); };

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await sb.rpc('gfs_sa_users_list');
    if (error) { flash(saErr(es, error)); setRows([]); }
    else setRows((data as SaUser[]) || []);
    setLoading(false);
  }, [es]);

  useEffect(() => { load(); }, [load]);

  const isMe = (u: SaUser) => !!myEmail && (u.email || '').toLowerCase() === myEmail.toLowerCase();

  const changeRole = async (u: SaUser, role: string) => {
    if (!role || role === u.role) return;
    if (role === 'super_admin' && !window.confirm(es ? `¿Dar Super Admin a ${u.email}? Tendrá todos los poderes.` : `Give Super Admin to ${u.email}?`)) return;
    setBusy(u.user_id);
    const { data, error } = await sb.rpc('gfs_sa_set_user_role', { p_user_id: u.user_id, p_role: role });
    setBusy('');
    if (error || !data?.ok) { flash(error ? saErr(es, error) : String(data?.error || 'Error')); return; }
    flash(es ? 'Perfil actualizado.' : 'Role updated.');
    load();
  };

  const setActive = async (u: SaUser, active: boolean) => {
    if (!active && !window.confirm(es ? `¿Desactivar a ${u.email}? No podrá entrar hasta que lo reactives.` : `Deactivate ${u.email}?`)) return;
    setBusy(u.user_id);
    try {
      await saEdge({ action: 'set_active', user_id: u.user_id, active });
      flash(active ? (es ? 'Cuenta reactivada.' : 'Account reactivated.') : (es ? 'Cuenta desactivada.' : 'Account deactivated.'));
      load();
    } catch (e: any) { flash(saErr(es, e)); }
    setBusy('');
  };

  const saveProfile = async () => {
    if (!edit) return;
    setBusy(edit.user_id);
    const { data, error } = await sb.rpc('gfs_sa_set_user_profile', {
      p_user_id: edit.user_id, p_display_name: edit.display_name, p_region: edit.region, p_technician_id: edit.technician_id,
    });
    setBusy('');
    if (error || !data?.ok) { flash(error ? saErr(es, error) : String(data?.error || 'Error')); return; }
    flash(es ? 'Datos guardados.' : 'Saved.');
    setEdit(null); load();
  };

  const createUser = async () => {
    if (!creating) return;
    const email = creating.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { flash(es ? 'Correo no válido.' : 'Invalid email.'); return; }
    if (creating.role === 'technician' && !/^\d{4}$/.test(creating.technician_id.trim())) { flash(es ? 'Para perfil Técnico pon su ID de 4 dígitos.' : 'Technician role needs a 4-digit tech ID.'); return; }
    const password = saTempPassword();
    setBusy('new');
    try {
      await saEdge({ action: 'create', email, password, display_name: creating.display_name.trim(), role: creating.role, region: creating.region, technician_id: creating.technician_id.trim() || null });
      setCreated({ email, password });
      setCreating(null);
      load();
    } catch (e: any) { flash(saErr(es, e)); }
    setBusy('');
  };

  const th = { padding: 8, borderBottom: '1px solid ' + C.border } as any;

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ color: C.dim, fontSize: 12 }}>{es ? 'Cuentas que entran con correo y contraseña.' : 'Accounts that sign in with email and password.'}</div>
        <div style={{ flex: 1 }} />
        <Btn onClick={load} color={C.dim}>{loading ? '…' : (es ? '↻ Actualizar' : '↻ Refresh')}</Btn>
        <Btn onClick={() => { setCreating({ email: '', display_name: '', role: 'viewer', region: 'miami', technician_id: '' }); setCreated(null); }} color={C.green}>+ {es ? 'Crear usuario' : 'Create user'}</Btn>
      </div>

      {msg && <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 9, padding: '8px 12px', color: C.text, fontSize: 12, marginBottom: 10 }}>{msg}</div>}

      {created && (
        <div style={{ background: C.card, border: '1px solid ' + C.green, borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ fontWeight: 800, color: C.green, marginBottom: 6 }}>✓ {es ? 'Usuario creado' : 'User created'}: {created.email}</div>
          <div style={{ color: C.dim, fontSize: 12, marginBottom: 8 }}>
            {es ? 'Contraseña temporal. Solo se muestra esta vez: cópiala y dásela a la persona en privado.' : 'Temporary password, shown only once.'}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <code style={{ background: C.bg, border: '1px solid ' + C.border, borderRadius: 8, padding: '8px 12px', color: C.text, fontSize: 15, letterSpacing: 1 }}>{created.password}</code>
            <Btn small onClick={() => { try { navigator.clipboard?.writeText(created.password); flash(es ? 'Copiada.' : 'Copied.'); } catch { /* noop */ } }} color={C.cyan}>{es ? 'Copiar' : 'Copy'}</Btn>
            <Btn small onClick={() => setCreated(null)} color={C.dim}>{es ? 'Listo, cerrar' : 'Done'}</Btn>
          </div>
        </div>
      )}

      {creating && (
        <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ fontWeight: 800, color: C.cyan, marginBottom: 10 }}>{es ? 'Nuevo usuario' : 'New user'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Correo' : 'Email'}</div>
              <input value={creating.email} onChange={e => setCreating({ ...creating, email: e.target.value })} autoComplete="off" style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Nombre' : 'Name'}</div>
              <input value={creating.display_name} onChange={e => setCreating({ ...creating, display_name: e.target.value })} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Perfil' : 'Role'}</div>
              <select value={creating.role} onChange={e => setCreating({ ...creating, role: e.target.value })} style={inputStyle}>
                {SA_ROLES.map(r => <option key={r.id} value={r.id}>{es ? r.es : r.en}</option>)}
              </select>
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Región' : 'Region'}</div>
              <select value={creating.region} onChange={e => setCreating({ ...creating, region: e.target.value })} style={inputStyle}>
                <option value="miami">miami</option>
                <option value="swfl">swfl</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'ID de técnico (si aplica)' : 'Tech ID (optional)'}</div>
              <input value={creating.technician_id} inputMode="numeric" maxLength={4} onChange={e => setCreating({ ...creating, technician_id: e.target.value.replace(/\D/g, '').slice(0, 4) })} style={inputStyle} />
            </div>
          </div>
          <div style={{ color: C.dim, fontSize: 11, marginTop: 8 }}>
            {es ? 'Se genera una contraseña temporal que verás una sola vez al crear la cuenta.' : 'A temporary password is generated and shown once.'}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Btn onClick={createUser} color={C.green} disabled={busy === 'new'}>{busy === 'new' ? '…' : (es ? 'Crear' : 'Create')}</Btn>
            <Btn onClick={() => setCreating(null)} color={C.dim}>{es ? 'Cancelar' : 'Cancel'}</Btn>
          </div>
        </div>
      )}

      {edit && (
        <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ fontWeight: 800, color: C.cyan, marginBottom: 10 }}>{es ? 'Editar datos' : 'Edit details'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Nombre' : 'Name'}</div>
              <input value={edit.display_name} onChange={e => setEdit({ ...edit, display_name: e.target.value })} style={inputStyle} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'Región' : 'Region'}</div>
              <select value={edit.region} onChange={e => setEdit({ ...edit, region: e.target.value })} style={inputStyle}>
                <option value="miami">miami</option>
                <option value="swfl">swfl</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: 10, color: C.dim, marginBottom: 3 }}>{es ? 'ID de técnico' : 'Tech ID'}</div>
              <input value={edit.technician_id} inputMode="numeric" maxLength={4} onChange={e => setEdit({ ...edit, technician_id: e.target.value.replace(/\D/g, '').slice(0, 4) })} style={inputStyle} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <Btn onClick={saveProfile} color={C.green} disabled={busy === edit.user_id}>{es ? 'Guardar' : 'Save'}</Btn>
            <Btn onClick={() => setEdit(null)} color={C.dim}>{es ? 'Cancelar' : 'Cancel'}</Btn>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Cargando…' : 'Loading…'}</div>
      ) : rows.length === 0 ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'No hay usuarios.' : 'No users.'}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ color: C.dim, textAlign: 'left' }}>
                <th style={th}>{es ? 'Correo' : 'Email'}</th>
                <th style={th}>{es ? 'Nombre' : 'Name'}</th>
                <th style={th}>{es ? 'Perfil' : 'Role'}</th>
                <th style={th}>{es ? 'Técnico' : 'Tech'}</th>
                <th style={th}>{es ? 'Estado' : 'Status'}</th>
                <th style={th}>{es ? 'Último acceso' : 'Last sign-in'}</th>
                <th style={th}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(u => (
                <tr key={u.user_id} style={{ borderBottom: '1px solid ' + C.border + '55', opacity: u.active === false ? 0.55 : 1 }}>
                  <td style={{ padding: 8, color: C.text }}>{u.email}{isMe(u) ? <span style={{ color: C.green, fontSize: 10, marginLeft: 6 }}>({es ? 'tú' : 'you'})</span> : null}</td>
                  <td style={{ padding: 8, color: C.dim }}>{u.display_name || '—'}</td>
                  <td style={{ padding: 8 }}>
                    <select value={u.role || ''} disabled={busy === u.user_id || isMe(u)} onChange={e => changeRole(u, e.target.value)}
                      style={{ ...inputStyle, maxWidth: 170, opacity: busy === u.user_id || isMe(u) ? 0.6 : 1 }}>
                      {!SA_ROLES.some(r => r.id === u.role) && <option value={u.role || ''}>{saRoleLabel(es, u.role)}</option>}
                      {SA_ROLES.map(r => <option key={r.id} value={r.id}>{es ? r.es : r.en}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: 8, color: C.dim }}>{u.technician_id || '—'}</td>
                  <td style={{ padding: 8 }}>
                    <span style={{ color: u.active === false ? C.red : C.green, fontWeight: 700, fontSize: 11 }}>
                      {u.active === false ? (es ? 'Inactivo' : 'Inactive') : (es ? 'Activo' : 'Active')}
                    </span>
                  </td>
                  <td style={{ padding: 8, color: u.last_sign_in_at ? C.dim : C.amber, fontSize: 12 }}>{saWhen(es, u.last_sign_in_at)}</td>
                  <td style={{ padding: 8, whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <Btn small onClick={() => setEdit({ user_id: u.user_id, display_name: u.display_name || '', region: u.region || 'miami', technician_id: u.technician_id || '' })} color={C.cyan}>{es ? 'Editar' : 'Edit'}</Btn>
                      {!isMe(u) && (u.active !== false
                        ? <Btn small onClick={() => setActive(u, false)} color={C.amber} disabled={busy === u.user_id}>{es ? 'Desactivar' : 'Deactivate'}</Btn>
                        : <Btn small onClick={() => setActive(u, true)} color={C.green} disabled={busy === u.user_id}>{es ? 'Reactivar' : 'Reactivate'}</Btn>)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ color: C.dim, fontSize: 11, marginTop: 8 }}>
            {es ? 'Tu propio perfil y tu estado no se pueden cambiar desde aquí, para que nunca te quedes fuera.' : 'Your own role and status are locked so you never lock yourself out.'}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña VISTA RÁPIDA por técnico — PILOTO 9001 — Super Admin v2
// Ruta del día, Done / Not Done / pendientes, fotos, audios, videos,
// trabajos hechos sin compartir por WhatsApp, último GPS e historial.
// ---------------------------------------------------------------------------
type SaOverview = {
  tech_id: string; tech_name: string; region: string | null; total: number; done: number; notdone: number;
  pending: number; photos: number; audios: number; videos: number; wa_pending: number; last_gps: string | null;
};
type SaDayJob = {
  route_id: string; job_id: string | null; address: string | null; city: string | null; status: string;
  pay_code: string | null; completed_at: string | null; photos: number; audios: number; videos: number; wa_shared: boolean;
};
type SaClosedJob = {
  route_id: string; job_date: string; job_id: string | null; address: string | null; city: string | null;
  status: string; pay_code: string | null; completed_at: string | null; photos: number;
};

function saMiamiDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function saStatusColor(s: string) { return s === 'done' ? C.green : s === 'notdone' ? C.red : C.amber; }
function saStatusLabel(es: boolean, s: string) { return s === 'done' ? 'Done' : s === 'notdone' ? 'Not Done' : (es ? 'Pendiente' : 'Pending'); }

function OverviewTab({ lang }: { lang: string }) {
  const es = lang === 'es';
  const [date, setDate] = useState(saMiamiDate());
  const [rows, setRows] = useState<SaOverview[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [sel, setSel] = useState<SaOverview | null>(null);
  const [day, setDay] = useState<SaDayJob[]>([]);
  const [hist, setHist] = useState<SaClosedJob[] | null>(null);
  const [hFrom, setHFrom] = useState(saMiamiDate(-14));
  const [hTo, setHTo] = useState(saMiamiDate());
  const [hQ, setHQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setMsg('');
    const { data, error } = await sb.rpc('gfs_sa_tech_overview', { p_date: date });
    if (error) { setMsg(saErr(es, error)); setRows([]); }
    else setRows((data as SaOverview[]) || []);
    setLoading(false);
  }, [date, es]);

  useEffect(() => { load(); }, [load]);

  const open = async (t: SaOverview) => {
    setSel(t); setDay([]); setHist(null);
    const { data, error } = await sb.rpc('gfs_sa_tech_day', { p_tech_id: t.tech_id, p_date: date });
    if (error) setMsg(saErr(es, error)); else setDay((data as SaDayJob[]) || []);
  };

  const loadHist = async () => {
    if (!sel) return;
    const { data, error } = await sb.rpc('gfs_sa_tech_closed_jobs', { p_tech_id: sel.tech_id, p_from: hFrom, p_to: hTo, p_q: hQ.trim() || null });
    if (error) setMsg(saErr(es, error)); else setHist((data as SaClosedJob[]) || []);
  };

  const tot = rows.reduce((a, r) => ({
    total: a.total + r.total, done: a.done + r.done, notdone: a.notdone + r.notdone, pending: a.pending + r.pending,
    photos: a.photos + r.photos, audios: a.audios + r.audios, videos: a.videos + r.videos, wa: a.wa + r.wa_pending,
  }), { total: 0, done: 0, notdone: 0, pending: 0, photos: 0, audios: 0, videos: 0, wa: 0 });

  const th = { padding: 8, borderBottom: '1px solid ' + C.border } as any;
  const num = (n: number, color: string) => <span style={{ color: n > 0 ? color : C.dim, fontWeight: 700 }}>{n}</span>;
  const timeOnly = (iso?: string | null) => {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleTimeString(es ? 'es-US' : 'en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }); } catch { return '—'; }
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="date" value={date} onChange={e => { setDate(e.target.value); setSel(null); }} style={{ ...inputStyle, maxWidth: 170 }} />
        <Btn small onClick={() => { setDate(saMiamiDate()); setSel(null); }} color={C.cyan}>{es ? 'Hoy' : 'Today'}</Btn>
        <div style={{ flex: 1 }} />
        <Btn onClick={load} color={C.dim}>{loading ? '…' : (es ? '↻ Actualizar' : '↻ Refresh')}</Btn>
      </div>

      {msg && <div style={{ background: C.card, border: '1px solid ' + C.red + '55', borderRadius: 9, padding: '8px 12px', color: C.text, fontSize: 12, marginBottom: 10 }}>{msg}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(110px,1fr))', gap: 8, marginBottom: 12 }}>
        {[
          [es ? 'Trabajos' : 'Jobs', tot.total, C.cyan], ['Done', tot.done, C.green], ['Not Done', tot.notdone, C.red],
          [es ? 'Pendientes' : 'Pending', tot.pending, C.amber], [es ? 'Fotos' : 'Photos', tot.photos, C.purple],
          [es ? 'Sin WhatsApp' : 'Not shared', tot.wa, C.orange],
        ].map(([l, v, c]: any) => (
          <div key={l} style={{ background: C.card, border: '1px solid ' + C.border, borderRadius: 10, padding: '10px 12px' }}>
            <div style={{ color: C.dim, fontSize: 10 }}>{l}</div>
            <div style={{ color: c, fontSize: 22, fontWeight: 900 }}>{v}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Cargando…' : 'Loading…'}</div>
      ) : rows.length === 0 ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'No hay trabajos para esa fecha.' : 'No jobs for that date.'}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ color: C.dim, textAlign: 'left' }}>
                <th style={th}>{es ? 'Técnico' : 'Tech'}</th><th style={th}>Total</th><th style={th}>Done</th><th style={th}>N/D</th>
                <th style={th}>{es ? 'Pend.' : 'Pend.'}</th><th style={th}>📷</th><th style={th}>🎙️</th><th style={th}>🎬</th>
                <th style={th}>{es ? 'Sin WA' : 'No WA'}</th><th style={th}>{es ? 'Último GPS' : 'Last GPS'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.tech_id} onClick={() => open(r)} style={{ borderBottom: '1px solid ' + C.border + '55', cursor: 'pointer', background: sel?.tech_id === r.tech_id ? C.cyan + '14' : 'transparent' }}>
                  <td style={{ padding: 8 }}><span style={{ color: C.cyan, fontWeight: 700 }}>{r.tech_id}</span> <span style={{ color: C.text }}>{r.tech_name}</span></td>
                  <td style={{ padding: 8, color: C.text }}>{r.total}</td>
                  <td style={{ padding: 8 }}>{num(r.done, C.green)}</td>
                  <td style={{ padding: 8 }}>{num(r.notdone, C.red)}</td>
                  <td style={{ padding: 8 }}>{num(r.pending, C.amber)}</td>
                  <td style={{ padding: 8 }}>{num(r.photos, C.purple)}</td>
                  <td style={{ padding: 8 }}>{num(r.audios, C.cyan)}</td>
                  <td style={{ padding: 8 }}>{num(r.videos, C.cyan)}</td>
                  <td style={{ padding: 8 }}>{num(r.wa_pending, C.orange)}</td>
                  <td style={{ padding: 8, color: C.dim, fontSize: 12 }}>{saWhen(es, r.last_gps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ color: C.dim, fontSize: 11, marginTop: 8 }}>
            {es ? '«Sin WA» = trabajos Done que no se han compartido por WhatsApp desde la app. Por ahora solo el piloto 9001 tiene ese paso, así que en los demás técnicos ese número no aplica todavía.' : '"No WA" only applies to the 9001 pilot for now.'}
          </div>
        </div>
      )}

      {sel && (
        <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 12, padding: 16, marginTop: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <div style={{ fontWeight: 900, color: C.cyan, fontSize: 15 }}>{sel.tech_id} · {sel.tech_name}</div>
            <div style={{ flex: 1 }} />
            <Btn small onClick={() => setSel(null)} color={C.dim}>{es ? 'Cerrar' : 'Close'}</Btn>
          </div>
          {day.length === 0 ? (
            <div style={{ color: C.dim, fontSize: 12 }}>{es ? 'Cargando ruta…' : 'Loading route…'}</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ color: C.dim, textAlign: 'left' }}>
                    <th style={th}>Job</th><th style={th}>{es ? 'Dirección' : 'Address'}</th><th style={th}>{es ? 'Estado' : 'Status'}</th>
                    <th style={th}>{es ? 'Hora' : 'Time'}</th><th style={th}>📷</th><th style={th}>🎙️</th><th style={th}>🎬</th><th style={th}>WA</th>
                  </tr>
                </thead>
                <tbody>
                  {day.map(j => (
                    <tr key={j.route_id} style={{ borderBottom: '1px solid ' + C.border + '55' }}>
                      <td style={{ padding: 6, color: C.text, fontWeight: 700 }}>{j.job_id || '—'}</td>
                      <td style={{ padding: 6, color: C.dim }}>{[j.address, j.city].filter(Boolean).join(', ') || '—'}</td>
                      <td style={{ padding: 6, color: saStatusColor(j.status), fontWeight: 700 }}>{saStatusLabel(es, j.status)}{j.pay_code ? ' · ' + j.pay_code : ''}</td>
                      <td style={{ padding: 6, color: C.dim }}>{timeOnly(j.completed_at)}</td>
                      <td style={{ padding: 6, color: C.text }}>{j.photos}</td>
                      <td style={{ padding: 6, color: C.text }}>{j.audios}</td>
                      <td style={{ padding: 6, color: C.text }}>{j.videos}</td>
                      <td style={{ padding: 6, color: j.wa_shared ? C.green : C.dim }}>{j.wa_shared ? '✓' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid ' + C.border }}>
            <div style={{ fontWeight: 800, color: C.text, marginBottom: 8 }}>📚 {es ? 'Historial de trabajos cerrados' : 'Closed jobs history'}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
              <input type="date" value={hFrom} onChange={e => setHFrom(e.target.value)} style={{ ...inputStyle, maxWidth: 160 }} />
              <input type="date" value={hTo} onChange={e => setHTo(e.target.value)} style={{ ...inputStyle, maxWidth: 160 }} />
              <input value={hQ} onChange={e => setHQ(e.target.value)} placeholder={es ? 'Job # o dirección' : 'Job # or address'} style={{ ...inputStyle, maxWidth: 220 }} />
              <Btn small onClick={loadHist} color={C.cyan}>{es ? 'Buscar' : 'Search'}</Btn>
            </div>
            {hist && (hist.length === 0 ? (
              <div style={{ color: C.dim, fontSize: 12 }}>{es ? 'Sin trabajos cerrados en ese rango.' : 'No closed jobs in that range.'}</div>
            ) : (
              <div style={{ overflowX: 'auto', maxHeight: 360, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ color: C.dim, textAlign: 'left' }}>
                      <th style={th}>{es ? 'Fecha' : 'Date'}</th><th style={th}>Job</th><th style={th}>{es ? 'Dirección' : 'Address'}</th>
                      <th style={th}>{es ? 'Estado' : 'Status'}</th><th style={th}>📷</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hist.map(j => (
                      <tr key={j.route_id} style={{ borderBottom: '1px solid ' + C.border + '55' }}>
                        <td style={{ padding: 6, color: C.dim }}>{j.job_date}</td>
                        <td style={{ padding: 6, color: C.text, fontWeight: 700 }}>{j.job_id || '—'}</td>
                        <td style={{ padding: 6, color: C.dim }}>{[j.address, j.city].filter(Boolean).join(', ') || '—'}</td>
                        <td style={{ padding: 6, color: saStatusColor(j.status), fontWeight: 700 }}>{saStatusLabel(es, j.status)}{j.pay_code ? ' · ' + j.pay_code : ''}</td>
                        <td style={{ padding: 6, color: C.text }}>{j.photos}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {hist.length >= 300 && <div style={{ color: C.dim, fontSize: 11, marginTop: 6 }}>{es ? 'Se muestran los 300 más recientes; acorta el rango para ver más.' : 'Showing 300 most recent.'}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pestaña REGISTRO DE CAMBIOS — PILOTO 9001 — Super Admin v2
// ---------------------------------------------------------------------------
type SaChange = {
  id: number; at: string; actor_id: string | null; actor_email: string | null; source: string | null;
  table_name: string; op: string; row_key: string | null; old_row: any; new_row: any; note: string | null;
};

function saDiff(c: SaChange) {
  if (c.note) return c.note;
  if (c.op === 'INSERT') return 'Creado: ' + Object.entries(c.new_row || {}).filter(([k, v]) => v !== null && !['created_at', 'updated_at'].includes(k)).map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : String(v))).slice(0, 6).join(', ');
  if (c.op === 'DELETE') return 'Borrado';
  const o = c.old_row || {}; const n = c.new_row || {};
  const keys = Object.keys(n).filter(k => k !== 'updated_at' && JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  return keys.map(k => k + ': ' + JSON.stringify(o[k] ?? null) + ' → ' + JSON.stringify(n[k] ?? null)).join(' · ') || '—';
}

function ChangesTab({ lang }: { lang: string }) {
  const es = lang === 'es';
  const [rows, setRows] = useState<SaChange[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setMsg('');
    const { data, error } = await sb.rpc('gfs_sa_changes_list', { p_limit: 200 });
    if (error) { setMsg(saErr(es, error)); setRows([]); }
    else setRows((data as SaChange[]) || []);
    setLoading(false);
  }, [es]);

  useEffect(() => { load(); }, [load]);

  const th = { padding: 8, borderBottom: '1px solid ' + C.border } as any;
  const tableLabel: Record<string, string> = { technicians: es ? 'Técnico' : 'Technician', user_profiles: es ? 'Perfil' : 'Profile', user_roles: es ? 'Rol' : 'Role', 'auth.users': es ? 'Cuenta' : 'Account' };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, alignItems: 'center' }}>
        <div style={{ color: C.dim, fontSize: 12 }}>{es ? 'Últimos 200 cambios a técnicos, usuarios y roles. El PIN nunca se guarda aquí.' : 'Last 200 changes. PINs are never stored here.'}</div>
        <div style={{ flex: 1 }} />
        <Btn onClick={load} color={C.dim}>{loading ? '…' : (es ? '↻ Actualizar' : '↻ Refresh')}</Btn>
      </div>
      {msg && <div style={{ background: C.card, border: '1px solid ' + C.red + '55', borderRadius: 9, padding: '8px 12px', color: C.text, fontSize: 12, marginBottom: 10 }}>{msg}</div>}
      {loading ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Cargando…' : 'Loading…'}</div>
      ) : rows.length === 0 ? (
        <div style={{ color: C.dim, padding: 20 }}>{es ? 'Todavía no hay cambios registrados.' : 'No changes yet.'}</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ color: C.dim, textAlign: 'left' }}>
                <th style={th}>{es ? 'Cuándo' : 'When'}</th><th style={th}>{es ? 'Quién' : 'Who'}</th><th style={th}>{es ? 'Qué' : 'What'}</th>
                <th style={th}>{es ? 'Registro' : 'Record'}</th><th style={th}>{es ? 'Cambio' : 'Change'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(c => (
                <tr key={c.id} style={{ borderBottom: '1px solid ' + C.border + '55', verticalAlign: 'top' }}>
                  <td style={{ padding: 6, color: C.dim, whiteSpace: 'nowrap' }}>{saWhen(es, c.at)}</td>
                  <td style={{ padding: 6, color: C.text }}>{c.actor_email || ({ portal: es ? 'Portal (PIN)' : 'Portal (PIN)', edge: es ? 'Servidor' : 'Server', sistema: es ? 'Sistema' : 'System' } as Record<string, string>)[c.source || ''] || '—'}</td>
                  <td style={{ padding: 6, color: C.cyan, whiteSpace: 'nowrap' }}>{(tableLabel[c.table_name] || c.table_name) + ' · ' + c.op}</td>
                  <td style={{ padding: 6, color: C.dim }}>{c.row_key || '—'}</td>
                  <td style={{ padding: 6, color: C.text, wordBreak: 'break-word' }}>{saDiff(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Componente principal — gateado por Super Admin
// ---------------------------------------------------------------------------
type SaTabId = 'overview' | 'techs' | 'jobs' | 'users' | 'changes' | 'roles';

export default function AdminConsole({ lang = 'es', auth }: { lang?: string; auth?: any }) {
  const es = lang === 'es';
  const [tab, setTab] = useState<SaTabId>('overview');

  const allowed = isSuperAdminSession(auth);

  if (!allowed) {
    return (
      <div style={{ background: C.card, border: '1px solid ' + C.red + '55', borderRadius: 12, padding: 20, color: C.text }}>
        <div style={{ fontSize: 18, fontWeight: 900, color: C.red, marginBottom: 6 }}>🔒 {es ? 'Acceso restringido' : 'Restricted access'}</div>
        <div style={{ color: C.dim, fontSize: 13 }}>
          {es
            ? 'Esta consola es solo para Super Admin, con sesión iniciada por correo/contraseña. El acceso por PIN no aplica.'
            : 'This console is Super Admin only, with an email/password session. PIN access does not qualify.'}
        </div>
      </div>
    );
  }

  const tabBtn = (id: SaTabId, label: string) => (
    <button onClick={() => setTab(id)} style={{
      background: tab === id ? C.cyan + '22' : 'transparent',
      border: '1px solid ' + (tab === id ? C.cyan : C.border),
      borderRadius: 9, padding: '8px 16px', color: tab === id ? C.cyan : C.dim,
      fontWeight: 700, fontSize: 13, cursor: 'pointer',
    }}>{label}</button>
  );

  return (
    <div style={{ color: C.text }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: 24, fontWeight: 900 }}>
          🛠️ {es ? 'Consola de administración' : 'Admin Console'}
        </div>
        <span style={{ background: C.green + '22', border: '1px solid ' + C.green, color: C.green, borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>SUPER ADMIN</span>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {tabBtn('overview', es ? '📊 Vista rápida' : '📊 Overview')}
        {tabBtn('techs', es ? '👷 Técnicos' : '👷 Technicians')}
        {tabBtn('jobs', es ? '🧰 Trabajos' : '🧰 Jobs')}
        {tabBtn('users', es ? '🔑 Usuarios' : '🔑 Users')}
        {tabBtn('changes', es ? '📝 Cambios' : '📝 Changes')}
        {tabBtn('roles', es ? '🛡️ Roles' : '🛡️ Roles')}
      </div>

      {tab === 'overview' && <OverviewTab lang={lang} />}
      {tab === 'techs' && <TechniciansTab lang={lang} />}
      {tab === 'jobs' && <JobsTab lang={lang} />}
      {tab === 'users' && <UsersTab lang={lang} myEmail={auth?.user?.email} />}
      {tab === 'changes' && <ChangesTab lang={lang} />}
      {tab === 'roles' && <RolesTab lang={lang} />}
    </div>
  );
}
