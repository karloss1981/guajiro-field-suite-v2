// =====================================================================
// TERMINAL DE BOLT — CANDADO DE LA GUAJIRO FIELD SUITE (código)
// Archivo en la raíz del proyecto: gfs-candado.cjs
// Regla de Carlos (26 dic 2026): para cambiar o agregar algo, no se toca
// lo demás. Ningún cambio se da por bueno si este candado sale CERRADO.
//
// Uso:
//   node gfs-candado.cjs foto
//       ANTES del cambio. Guarda huella de todos los archivos y de las
//       piezas protegidas en gfs-backup/candado-foto.json.
//   node gfs-candado.cjs revisar --permitir src/a.tsx,src/b.tsx [--tocar NOMBRE] [--sin-build]
//       DESPUÉS del cambio. Cierra el candado si:
//         - cambió, apareció o desapareció un archivo que no está en --permitir
//         - falta una pieza protegida (lista PROTEGIDAS abajo)
//         - cambió una sección protegida sin --tocar NOMBRE (eso se le pregunta a Carlos antes)
//         - bajó el número de candados del piloto 9001 (isPilotTech) en un archivo
//         - el .env no apunta a avbhpazpfgnskgvbopce
//         - TypeScript o el build dan error
//   node gfs-candado.cjs estado
//       Solo revisa piezas protegidas, .env y TypeScript, sin comparar con la foto.
// No cambia ningún archivo del proyecto. Solo escribe gfs-backup/candado-*.
// =====================================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

// ---------------------------------------------------------------------
// SECCIÓN 1 — Lo que ya funciona y no se puede romper
// Cada pieza: archivo + textos que tienen que seguir ahí.
// ---------------------------------------------------------------------
const PROTEGIDAS = [
  { nombre: 'conexion-supabase', archivo: 'src/config/supabase.ts', textos: ['avbhpazpfgnskgvbopce', 'createClient'] },
  { nombre: 'entrada-pin-tecnico', archivo: 'src/services/security.service.ts', textos: ['verify_technician_pin'] },
  { nombre: 'pantalla-entrada', archivo: 'src/features/auth/pages/LoginPage.tsx', textos: ['signInWithPassword', 'gps_consent'] },
  { nombre: 'consentimiento-gps', archivo: 'src/features/technician/services/gpsConsent.ts', textos: [] },
  { nombre: 'portal-tecnico', archivo: 'src/features/technician/pages/TechPortal.tsx', textos: ['tech_locations', 'isPilotTech'] },
  { nombre: 'tarjeta-trabajo', archivo: 'src/features/technician/components/TechJobCard.tsx', textos: ['isPilotTech'] },
  { nombre: 'fotos-antes-despues', archivo: 'src/features/technician/components/InlineTechPhotoManager.tsx', textos: ['uploadDirect', 'imageCompression', "'before'"] },
  { nombre: 'servicio-fotos', archivo: 'src/services/photos.service.ts', textos: ['job-photos', "from('job_photos')"] },
  { nombre: 'cola-fotos-sin-senal', archivo: 'src/offline/photoUploadQueue.ts', textos: ['job-photos'] },
  { nombre: 'whatsapp-piloto-9001', archivo: 'src/features/technician/components/VoiceNoteTools.tsx', textos: ['gfs-purge-temp-media', 'job-media'] },
  { nombre: 'mi-historial', archivo: 'src/features/technician/pages/TechHistoryPage.tsx', textos: [] },
  { nombre: 'piloto-9001', archivo: 'src/config/pilot.ts', textos: ['9001'] },
  { nombre: 'portal-supervisor', archivo: 'src/features/supervisor/pages/SupervisorPortal.tsx', textos: ['confirmDeleteJob', 'not_done_reports'] },
  { nombre: 'pestana-trabajos-admin', archivo: 'src/features/supervisor/components/AdminConsole.tsx', textos: ['// Pestaña TRABAJOS'] },
  { nombre: 'archivo-de-rutas', archivo: 'src/services/routeArchive.service.ts', textos: [] },
  { nombre: 'pantalla-archivo', archivo: 'src/features/supervisor/components/RouteArchive.tsx', textos: [] },
  { nombre: 'notificaciones-push', archivo: 'src/services/push.service.ts', textos: [] },
];

// Secciones que no deben cambiar ni una letra (entre dos marcas del archivo).
const SECCIONES = [
  { nombre: 'pestana-trabajos-admin', archivo: 'src/features/supervisor/components/AdminConsole.tsx', desde: '// Pestaña TRABAJOS', hasta: '// Pestaña ROLES' },
];

// ---------------------------------------------------------------------
// SECCIÓN 2 — Utilidades
// ---------------------------------------------------------------------
const RAIZ = process.cwd();
const FOTO = path.join(RAIZ, 'gfs-backup', 'candado-foto.json');
const VIGILAR = ['src', 'index.html', 'package.json', 'vite.config.ts', 'vite.config.js', 'tsconfig.json', 'tsconfig.app.json', 'public'];
const IGNORAR = /(\.bak\d*$|\.orig$|node_modules|[\\/]dist[\\/])/;

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
const leer = (rel) => { try { return fs.readFileSync(path.join(RAIZ, rel), 'utf8'); } catch { return null; } };

function listar(rel, out) {
  const abs = path.join(RAIZ, rel);
  if (!fs.existsSync(abs) || IGNORAR.test(rel)) return;
  const st = fs.statSync(abs);
  if (st.isDirectory()) { for (const n of fs.readdirSync(abs)) listar(path.join(rel, n), out); }
  else out[rel.split(path.sep).join('/')] = sha(fs.readFileSync(abs));
}

function seccion(s) {
  const t = leer(s.archivo); if (t == null) return null;
  const a = t.indexOf(s.desde); const b = t.indexOf(s.hasta, a + 1);
  if (a < 0 || b < 0) return null;
  return sha(t.slice(a, b));
}

function pilotos() {
  const out = {};
  const todos = {}; listar('src', todos);
  for (const f of Object.keys(todos)) {
    const t = leer(f); if (!t) continue;
    const n = (t.match(/isPilotTech/g) || []).length; if (n) out[f] = n;
  }
  return out;
}

function foto() {
  const archivos = {}; for (const v of VIGILAR) listar(v, archivos);
  const secciones = {}; for (const s of SECCIONES) secciones[s.nombre] = seccion(s);
  return { fecha: new Date().toISOString(), archivos, secciones, pilotos: pilotos() };
}

// ---------------------------------------------------------------------
// SECCIÓN 3 — Pruebas
// ---------------------------------------------------------------------
function revisarPiezas(fallas) {
  for (const p of PROTEGIDAS) {
    const t = leer(p.archivo);
    if (t == null) { fallas.push(`Falta el archivo protegido ${p.archivo} (${p.nombre})`); continue; }
    for (const x of p.textos) if (!t.includes(x)) fallas.push(`${p.nombre}: ya no está "${x}" en ${p.archivo}`);
  }
}

function revisarEnv(fallas) {
  const e = leer('.env');
  if (e == null) { fallas.push('.env no existe'); return; }
  if (!/avbhpazpfgnskgvbopce/.test(e)) fallas.push('.env no apunta a avbhpazpfgnskgvbopce (se reseteó: hay que reescribirlo)');
}

function revisarTs(fallas, conBuild) {
  try { execSync('npx tsc --noEmit -p tsconfig.app.json', { stdio: 'pipe' }); console.log('  TypeScript: 0 errores'); }
  catch (e) {
    const s = String(e.stdout || '') + String(e.stderr || '');
    const n = (s.match(/error TS/g) || []).length;
    fallas.push(`TypeScript: ${n || '?'} errores`); console.log(s.split('\n').slice(0, 15).join('\n'));
  }
  if (!conBuild) return;
  try { execSync('npx vite build', { stdio: 'pipe' }); console.log('  Build: OK'); }
  catch (e) { fallas.push('El build falló'); console.log(String(e.stdout || '').split('\n').slice(-15).join('\n')); }
}

function opcion(nombre) {
  const i = process.argv.indexOf(nombre); return i > 0 ? (process.argv[i + 1] || '') : null;
}

function cierre(fallas) {
  console.log('');
  if (fallas.length === 0) { console.log('CANDADO ABIERTO: nada de lo que ya funciona cambió.'); fs.writeFileSync(path.join(RAIZ, 'gfs-backup', 'candado-ultimo.txt'), 'ABIERTO ' + new Date().toISOString()); return; }
  console.log(`CANDADO CERRADO (${fallas.length}). El cambio no se acepta ni se publica:`);
  for (const f of fallas) console.log('  - ' + f);
  fs.writeFileSync(path.join(RAIZ, 'gfs-backup', 'candado-ultimo.txt'), 'CERRADO ' + new Date().toISOString() + '\n' + fallas.join('\n'));
  process.exitCode = 1;
}

// ---------------------------------------------------------------------
// SECCIÓN 4 — Comandos
// ---------------------------------------------------------------------
const cmd = process.argv[2];
fs.mkdirSync(path.join(RAIZ, 'gfs-backup'), { recursive: true });

if (cmd === 'foto') {
  const f = foto();
  const fallas = []; revisarPiezas(fallas); revisarEnv(fallas);
  fs.writeFileSync(FOTO, JSON.stringify(f, null, 1));
  console.log(`Foto guardada: ${Object.keys(f.archivos).length} archivos, ${Object.keys(f.pilotos).length} archivos con candado 9001.`);
  if (fallas.length) { console.log('OJO: ya antes del cambio falla esto:'); for (const x of fallas) console.log('  - ' + x); }
} else if (cmd === 'revisar') {
  if (!fs.existsSync(FOTO)) { console.log('No hay foto. Corre primero: node gfs-candado.cjs foto'); process.exit(1); }
  const antes = JSON.parse(fs.readFileSync(FOTO, 'utf8'));
  const ahora = foto();
  const permitir = (opcion('--permitir') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const tocar = (opcion('--tocar') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const fallas = [];
  const nombres = new Set([...Object.keys(antes.archivos), ...Object.keys(ahora.archivos)]);
  const cambiados = [];
  for (const f of nombres) {
    if (antes.archivos[f] === ahora.archivos[f]) continue;
    const como = !antes.archivos[f] ? 'nuevo' : !ahora.archivos[f] ? 'borrado' : 'cambiado';
    cambiados.push(`${f} (${como})`);
    if (!permitir.includes(f)) fallas.push(`Se tocó ${f} (${como}) y no estaba permitido`);
  }
  for (const s of SECCIONES) {
    if (antes.secciones[s.nombre] !== ahora.secciones[s.nombre] && !tocar.includes(s.nombre))
      fallas.push(`Cambió la sección protegida ${s.nombre} (preguntar a Carlos y usar --tocar ${s.nombre})`);
  }
  for (const [f, n] of Object.entries(antes.pilotos)) {
    const m = ahora.pilotos[f] || 0;
    if (m < n) fallas.push(`${f}: bajó el candado del piloto 9001 (isPilotTech ${n} → ${m}); un cambio del piloto podría salir a todos`);
  }
  revisarPiezas(fallas); revisarEnv(fallas);
  console.log('Archivos cambiados: ' + (cambiados.length ? '\n  ' + cambiados.join('\n  ') : 'ninguno'));
  revisarTs(fallas, !process.argv.includes('--sin-build'));
  cierre(fallas);
} else if (cmd === 'estado') {
  const fallas = []; revisarPiezas(fallas); revisarEnv(fallas); revisarTs(fallas, false); cierre(fallas);
} else {
  console.log('Uso: node gfs-candado.cjs foto | revisar --permitir a,b [--tocar NOMBRE] [--sin-build] | estado');
}
