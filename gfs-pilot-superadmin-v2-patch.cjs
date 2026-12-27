// ============================================================================
// 🖥 TERMINAL DE BOLT — GFS: Panel Super Admin v2 (parche, NO publica nada)
//
// Uso (en la raíz del proyecto, donde está package.json):
//   node gfs-pilot-superadmin-v2-patch.cjs           -> aplica
//   node gfs-pilot-superadmin-v2-patch.cjs --revert  -> deja el archivo como estaba
//
// Toca SOLO 1 archivo: src/features/supervisor/components/AdminConsole.tsx
// (la Consola de administración, que solo abre con la sesión de correo
//  Super Admin; ningún técnico ni supervisor por PIN la ve).
// Diferencia con v1: la pestaña ROLES y la pestaña TRABAJOS se quedan
// EXACTAMENTE como están (se copian tal cual del archivo). Solo cambia la
// pestaña Técnicos y se agregan Vista rápida, Usuarios y Cambios.
// Toma el código de las pestañas nuevas de gfs-pilot-superadmin-patch.cjs (v1).
// ============================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = process.cwd();
const REL = 'src/features/supervisor/components/AdminConsole.tsx';
const BACKUP = path.join(ROOT, 'gfs-backup', 'AdminConsole.tsx.superadmin2.bak');
const V1 = path.join(ROOT, 'gfs-pilot-superadmin-patch.cjs');
const MARK = 'PILOTO 9001 — Super Admin v2';
const V1_SHA = '14b65243a5de8cfd';
const salir = (m) => { console.log(m); process.exit(1); };

// SECCIÓN 0 — Revertir
if (process.argv.includes('--revert')) {
  if (!fs.existsSync(BACKUP)) { console.log('⚠️  No hay copia (no se tocó).'); process.exit(0); }
  fs.copyFileSync(BACKUP, path.join(ROOT, REL));
  console.log('↩️  Restaurado ' + REL);
  process.exit(0);
}

// SECCIÓN 1 — Comprobaciones del archivo (si algo no encaja, no escribe nada)
const file = path.join(ROOT, REL);
if (!fs.existsSync(file)) salir('❌ No encuentro ' + REL + '. Corre esto en la raíz del proyecto.');
const old = fs.readFileSync(file, 'utf8');
if (old.includes(MARK)) { console.log('ℹ️  El parche v2 ya está aplicado. No hago nada.'); process.exit(0); }
if (old.includes('Super Admin v1')) salir('❌ El archivo tiene el panel v1. Revierte v1 primero. No toco nada.');
const DASH = '// ---------------------------------------------------------------------------\n';
const A_TECH = DASH + '// Pestaña TÉCNICOS\n';
const A_JOBS = DASH + '// Pestaña TRABAJOS';
const A_ROLES = DASH + '// Pestaña ROLES';
const A_MAIN = DASH + '// Componente principal';
const count = (s, a) => s.split(a).length - 1;
for (const [n, a] of [['TÉCNICOS', A_TECH], ['TRABAJOS', A_JOBS], ['ROLES', A_ROLES], ['Componente principal', A_MAIN]]) {
  if (count(old, a) !== 1) salir('❌ No encuentro una sola vez la sección «' + n + '». No toco nada.');
}
for (const need of ['isSuperAdminSession', 'function JobsTab(', 'function RolesTab(', 'function Btn(', 'const inputStyle', 'const C = {', 'export default function AdminConsole(']) {
  if (!old.includes(need)) salir('❌ AdminConsole.tsx no es el esperado (falta: ' + need + '). No toco nada.');
}
const iT = old.indexOf(A_TECH), iJ = old.indexOf(A_JOBS), iR = old.indexOf(A_ROLES), iM = old.indexOf(A_MAIN);
if (!(iT < iJ && iJ < iR && iR < iM && iM < old.indexOf('export default function AdminConsole('))) salir('❌ Las secciones no están en el orden esperado. No toco nada.');

// SECCIÓN 2 — Código de las pestañas nuevas (de v1, comprobado)
if (!fs.existsSync(V1)) salir('❌ No encuentro gfs-pilot-superadmin-patch.cjs (v1). No toco nada.');
const v1 = fs.readFileSync(V1, 'utf8').split('\n');
const lit = (n) => {
  const l = v1.find((x) => x.startsWith('const ' + n + ' = '));
  if (!l) salir('❌ v1 no trae ' + n + '. No toco nada.');
  return JSON.parse(l.slice(('const ' + n + ' = ').length).replace(/;\s*$/, ''));
};
let NEW_TECH = lit('NEW_TECH'), NEW_REST = lit('NEW_REST');
if (crypto.createHash('sha256').update(NEW_TECH + NEW_REST).digest('hex').slice(0, 16) !== V1_SHA) salir('❌ v1 no es la versión revisada. No toco nada.');
NEW_TECH = NEW_TECH.split('Super Admin v1').join('Super Admin v2');
NEW_REST = NEW_REST.split('Super Admin v1').join('Super Admin v2');

// SECCIÓN 3 — Componente principal: agregar la pestaña Roles (la de siempre)
const cambiar = (s, a, b) => { if (count(s, a) !== 1) salir('❌ No encuentro una sola vez: ' + a.slice(0, 60) + '. No toco nada.'); return s.replace(a, b); };
NEW_REST = cambiar(NEW_REST,
  "type SaTabId = 'overview' | 'techs' | 'jobs' | 'users' | 'changes';",
  "type SaTabId = 'overview' | 'techs' | 'jobs' | 'users' | 'changes' | 'roles';");
NEW_REST = cambiar(NEW_REST,
  "{tabBtn('changes', es ? '📝 Cambios' : '📝 Changes')}",
  "{tabBtn('changes', es ? '📝 Cambios' : '📝 Changes')}\n        {tabBtn('roles', es ? '🛡️ Roles' : '🛡️ Roles')}");
NEW_REST = cambiar(NEW_REST,
  "{tab === 'changes' && <ChangesTab lang={lang} />}",
  "{tab === 'changes' && <ChangesTab lang={lang} />}\n      {tab === 'roles' && <RolesTab lang={lang} />}");
const iRestMain = NEW_REST.indexOf(A_MAIN);
if (iRestMain < 0) salir('❌ v1 no trae el componente principal. No toco nada.');

// SECCIÓN 4 — Armar: cabecera (igual) + Técnicos nuevo + Trabajos y Roles (igual) + resto nuevo
const NEW = old.slice(0, iT) + NEW_TECH + old.slice(iJ, iM) + NEW_REST;
if (!NEW.includes(old.slice(iJ, iR)) || !NEW.includes(old.slice(iR, iM))) salir('❌ Trabajos o Roles no quedaron iguales. No toco nada.');

// SECCIÓN 5 — Escribir
fs.mkdirSync(path.dirname(BACKUP), { recursive: true });
fs.writeFileSync(BACKUP, old);
fs.writeFileSync(file, NEW);
console.log('✅ Panel Super Admin v2 aplicado (Roles y Trabajos intactos). Copia en gfs-backup/.');
console.log('   Siguiente: node gfs-candado.cjs revisar --permitir ' + REL);
