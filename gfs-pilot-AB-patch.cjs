// ============================================================================
// 🖥 TERMINAL DE BOLT — GFS PILOTO A + B (parche, NO publica nada)
//
// Uso (en la raíz del proyecto, donde está package.json):
//   node gfs-pilot-AB-patch.cjs           -> aplica el parche
//   node gfs-pilot-AB-patch.cjs --revert  -> deja los 2 archivos como estaban
//
// Toca SOLO 2 archivos:
//   src/features/supervisor/components/AdminConsole.tsx   (A)
//   src/features/supervisor/pages/SupervisorPortal.tsx    (B)
// Antes de escribir guarda copia en gfs-backup/ (fuera de src, no se compila).
// Si un punto de anclaje no aparece exactamente 1 vez, NO escribe nada y
// dice cuál falló (puede pasar si Bolt tiene una versión distinta).
// ============================================================================
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const FILES = {
  admin: 'src/features/supervisor/components/AdminConsole.tsx',
  portal: 'src/features/supervisor/pages/SupervisorPortal.tsx',
};
const BACKUP_DIR = path.join(ROOT, 'gfs-backup');
const MARK = 'PILOTO A — Acceso con correo + PIN';

// ---------------------------------------------------------------------------
// SECCIÓN 0 — Revertir
// ---------------------------------------------------------------------------
if (process.argv.includes('--revert')) {
  for (const rel of Object.values(FILES)) {
    const bak = path.join(BACKUP_DIR, path.basename(rel) + '.bak');
    if (!fs.existsSync(bak)) { console.log('⚠️  No hay copia de ' + rel + ' (no se tocó).'); continue; }
    fs.copyFileSync(bak, path.join(ROOT, rel));
    console.log('↩️  Restaurado ' + rel);
  }
  process.exit(0);
}

// ---------------------------------------------------------------------------
// SECCIÓN 1 — Utilidades: reemplazo exacto con verificación
// ---------------------------------------------------------------------------
const errors = [];
function count(hay, needle) { return hay.split(needle).length - 1; }
function replaceOnce(label, src, oldText, newText) {
  const n = count(src, oldText);
  if (n !== 1) { errors.push(label + ' (encontrado ' + n + ' veces, se esperaba 1)'); return src; }
  return src.replace(oldText, () => newText);
}
function replaceBetween(label, src, startText, endText, mustContain, newText) {
  const a = src.indexOf(startText);
  const b = a >= 0 ? src.indexOf(endText, a) : -1;
  if (a < 0 || b < 0 || count(src, startText) !== 1) { errors.push(label + ' (no se encontró el bloque)'); return src; }
  const old = src.slice(a, b);
  if (!old.includes(mustContain)) { errors.push(label + ' (el bloque no es el esperado)'); return src; }
  return src.slice(0, a) + newText + src.slice(b);
}

for (const rel of Object.values(FILES)) {
  if (!fs.existsSync(path.join(ROOT, rel))) { console.log('❌ No encuentro ' + rel + '. Corre esto en la raíz del proyecto.'); process.exit(1); }
}
let admin = fs.readFileSync(path.join(ROOT, FILES.admin), 'utf8');
let portal = fs.readFileSync(path.join(ROOT, FILES.portal), 'utf8');
if (admin.includes(MARK) || portal.includes('PILOTO B')) {
  console.log('ℹ️  El parche ya está aplicado. No hice nada.'); process.exit(0);
}

// ---------------------------------------------------------------------------
// SECCIÓN 2 — AdminConsole.tsx (A)
// ---------------------------------------------------------------------------

// A1. Debajo de DELETE_PHRASE: credenciales del piloto en memoria
admin = replaceOnce('A1 DELETE_PHRASE', admin,
`const DELETE_PHRASE = 'BORRAR PERMANENTE';
`,
`const DELETE_PHRASE = 'BORRAR PERMANENTE';

// ---------------------------------------------------------------------------
// ${MARK} (solo karloss1981@gmail.com)
// Correo + PIN viven solo en memoria: se borran al recargar la página.
// Cada acción vuelve a validar correo + PIN en el servidor (funciones gfs_admin_*).
// ---------------------------------------------------------------------------
let gfsAdminCreds: { email: string; pin: string } | null = null;
export function isGfsAdminUnlocked(): boolean { return gfsAdminCreds !== null; }
export function getGfsAdminCreds(): { email: string; pin: string } | null { return gfsAdminCreds; }
`);

// A2. Técnicos → Borrado permanente: con PIN usa la función del servidor
admin = replaceOnce('A2 borrar técnico', admin,
`      const { error } = await sb.from('technicians').delete().eq('id', confirmDelete.id);
      if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); return; }
`,
`      if (gfsAdminCreds) { // PILOTO A
        const { data, error } = await sb.rpc('gfs_admin_delete_technician', { p_email: gfsAdminCreds.email, p_pin: gfsAdminCreds.pin, p_tech_id: confirmDelete.id });
        if (error || !(data as any)?.ok) { flash((es ? 'Error: ' : 'Error: ') + (error?.message || (data as any)?.error || 'no autorizado')); return; }
      } else {
      const { error } = await sb.from('technicians').delete().eq('id', confirmDelete.id);
      if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); return; }
      }
`);

// A3. Roles → cargar: con PIN lee por la función del servidor
admin = replaceOnce('A3 cargar roles', admin,
`    try {
      const [u, r, ur] = await Promise.all([
`,
`    if (gfsAdminCreds) { // PILOTO A
      try {
        const { data } = await sb.rpc('gfs_admin_roles_data', { p_email: gfsAdminCreds.email, p_pin: gfsAdminCreds.pin });
        if ((data as any)?.ok) {
          setUsers(((data as any).users as UserProfile[]) || []);
          setRoles(((data as any).roles as RoleDef[]) || []);
          setAssignments(((data as any).assignments as UserRole[]) || []);
        }
      } catch { /* noop */ }
      setLoading(false);
      return;
    }
    try {
      const [u, r, ur] = await Promise.all([
`);

// A4. Roles → asignar: con PIN usa la función del servidor
admin = replaceOnce('A4 asignar rol', admin,
`    try {
      await sb.from('user_roles').delete().eq('user_id', userId);
`,
`    if (gfsAdminCreds) { // PILOTO A
      try {
        const { data, error } = await sb.rpc('gfs_admin_assign_role', { p_email: gfsAdminCreds.email, p_pin: gfsAdminCreds.pin, p_user_id: userId, p_role_id: roleId || null });
        if (error || !(data as any)?.ok) flash((es ? 'Error: ' : 'Error: ') + (error?.message || (data as any)?.error || 'no autorizado'));
        else { flash(es ? 'Rol actualizado.' : 'Role updated.'); await load(); }
      } catch (e: any) { flash((es ? 'Error: ' : 'Error: ') + (e?.message || e)); }
      setBusy('');
      return;
    }
    try {
      await sb.from('user_roles').delete().eq('user_id', userId);
`);

// A5. Componente principal: el bloque rojo "Acceso restringido" se cambia por
//     el formulario correo + PIN. La sesión por correo/contraseña sigue igual.
admin = replaceBetween('A5 candado consola', admin,
`  const allowed = isSuperAdminSession(auth);`,
`  const tabBtn = (`,
`Acceso restringido`,
`  // PILOTO A: formulario correo + PIN (los hooks van antes del return)
  const [unlocked, setUnlocked] = useState<boolean>(isGfsAdminUnlocked());
  const [gEmail, setGEmail] = useState('');
  const [gPin, setGPin] = useState('');
  const [gBusy, setGBusy] = useState(false);
  const [gMsg, setGMsg] = useState('');

  const tryUnlock = async () => {
    const email = gEmail.trim().toLowerCase();
    const pin = gPin.trim();
    if (!email || !pin) { setGMsg(es ? 'Escribe correo y PIN.' : 'Enter email and PIN.'); return; }
    setGBusy(true); setGMsg('');
    try {
      const { data, error } = await sb.rpc('gfs_admin_unlock', { p_email: email, p_pin: pin });
      if (!error && (data as any)?.ok) { gfsAdminCreds = { email, pin }; setGPin(''); setUnlocked(true); }
      else setGMsg(es ? 'Correo o PIN incorrecto. Con 5 intentos fallidos se bloquea 15 minutos.' : 'Wrong email or PIN. 5 failed tries lock it for 15 minutes.');
    } catch { setGMsg(es ? 'No se pudo verificar. Revisa la conexión.' : 'Could not verify. Check the connection.'); }
    setGBusy(false);
  };

  const allowed = isSuperAdminSession(auth) || unlocked;

  if (!allowed) {
    return (
      <div style={{ background: C.card, border: '1px solid ' + C.cyan + '55', borderRadius: 12, padding: 20, color: C.text, maxWidth: 420 }}>
        <div style={{ fontSize: 18, fontWeight: 900, color: C.cyan, marginBottom: 6 }}>🔒 {es ? 'Consola de administración' : 'Admin Console'}</div>
        <div style={{ color: C.dim, fontSize: 13, marginBottom: 12 }}>
          {es ? 'Entra con tu correo de Super Admin y tu PIN.' : 'Enter your Super Admin email and PIN.'}
        </div>
        <input type="email" value={gEmail} onChange={e => setGEmail(e.target.value)} placeholder={es ? 'Correo' : 'Email'} autoComplete="username" style={{ ...inputStyle, marginBottom: 8 }} />
        <input type="password" inputMode="numeric" value={gPin} onChange={e => setGPin(e.target.value.replace(/\\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter') tryUnlock(); }} placeholder="PIN" autoComplete="off" style={{ ...inputStyle, marginBottom: 10 }} />
        {gMsg && <div style={{ color: C.red, fontSize: 12, marginBottom: 10 }}>{gMsg}</div>}
        <Btn onClick={tryUnlock} disabled={gBusy} color={C.green}>{gBusy ? '…' : (es ? 'Entrar' : 'Enter')}</Btn>
      </div>
    );
  }

`);

// ---------------------------------------------------------------------------
// SECCIÓN 3 — SupervisorPortal.tsx (B)
// ---------------------------------------------------------------------------

// B1. Import (misma línea, agrega 2 nombres)
portal = replaceOnce('B1 import AdminConsole', portal,
`import AdminConsole from '../components/AdminConsole';`,
`import AdminConsole, { getGfsAdminCreds, isGfsAdminUnlocked } from '../components/AdminConsole';`);

// B2. Debajo de isAdmin: quién ve el botón del piloto
portal = replaceOnce('B2 isAdmin', portal,
`  const isAdmin=isAdminRole(effectiveRole);
`,
`  const isAdmin=isAdminRole(effectiveRole);
  // PILOTO B: botón Eliminar por trabajo también para tu correo (sesión Super Admin por correo, o consola abierta con correo + PIN). El rol admin no cambia.
  const gfsPilotDelete=!isAdmin&&(isSuperAdminSession(auth)||isGfsAdminUnlocked());
`);

// B3. confirmDeleteJob: rama del piloto antes de la del admin (la del admin queda igual)
portal = replaceOnce('B3 confirmDeleteJob', portal,
`  const confirmDeleteJob=async()=>{
`,
`  const confirmDeleteJob=async()=>{
    // PILOTO B: valida correo + PIN en el servidor y borra igual que la ruta admin
    if(deleteJobTarget&&!isAdmin&&gfsPilotDelete){
      if(deleteJobPhrase.trim().toUpperCase()!=='DELETE JOB'){showT(lang==='es'?'❌ Escribe DELETE JOB':'❌ Type DELETE JOB');return;}
      const gEmail=getGfsAdminCreds()?.email||String(auth?.user?.email||'');
      const{data,error}=await sb.rpc('gfs_admin_delete_route_job',{p_email:gEmail,p_pin:deleteJobPin,p_route_id:deleteJobTarget.id});
      if(error||!(data as any)?.ok){showT(lang==='es'?'❌ PIN incorrecto o sin permiso':'❌ Wrong PIN or not allowed');return;}
      setDeleteJobTarget(null);setDeleteJobPin('');setDeleteJobPassword('');setDeleteJobPhrase('');
      await loadAll();
      showT(lang==='es'?'🗑️ Trabajo eliminado de la ruta':'🗑️ Job removed from route');
      return;
    }
`);

// B4. Botón por trabajo: misma condición + piloto
portal = replaceOnce('B4 botón Eliminar', portal,
`{isAdmin&&<button onClick={()=>{setDeleteJobTarget(job);`,
`{(isAdmin||gfsPilotDelete)&&<button onClick={()=>{setDeleteJobTarget(job);`);

// ---------------------------------------------------------------------------
// SECCIÓN 4 — Escribir (solo si todo encajó)
// ---------------------------------------------------------------------------
if (errors.length) {
  console.log('❌ No escribí nada. Estos puntos no encajan con tu versión de Bolt:');
  errors.forEach(e => console.log('   - ' + e));
  console.log('Mándale este mensaje a Claude para ajustar el parche.');
  process.exit(1);
}
fs.mkdirSync(BACKUP_DIR, { recursive: true });
for (const [key, rel] of Object.entries(FILES)) {
  fs.copyFileSync(path.join(ROOT, rel), path.join(BACKUP_DIR, path.basename(rel) + '.bak'));
  fs.writeFileSync(path.join(ROOT, rel), key === 'admin' ? admin : portal);
}
console.log('✅ Parche A + B aplicado en 2 archivos (copia en gfs-backup/). NO se publicó nada.');
console.log('   Siguiente: npm run build  (solo compila; no publica)');
console.log('   Para deshacer: node gfs-pilot-AB-patch.cjs --revert');
