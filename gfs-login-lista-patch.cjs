// ============================================================================
// 🖥 TERMINAL DE BOLT — GFS: lista de entrada de técnicos solo con los de la
// base de datos (parche, NO publica nada)
//
// Uso (en la raíz del proyecto, donde está package.json):
//   node gfs-login-lista-patch.cjs --ver     -> solo muestra la consulta para
//                                              ver quién saldría de la lista
//   node gfs-login-lista-patch.cjs           -> aplica
//   node gfs-login-lista-patch.cjs --revert  -> deja el archivo como estaba
//
// Toca SOLO 1 archivo: src/features/auth/pages/LoginPage.tsx
// Cambia SOLO el bloque "const techs=useMemo(...)" que arma la lista del
// desplegable de entrada (y del de cambiar PIN de esa misma pantalla).
//
// Hoy esa lista = lista fija del código (src/legacy/data.ts) + los técnicos
// activos de la tabla technicians. Por eso siguen saliendo técnicos que ya no
// están en la tabla (Wilfredo 7191 y los 9 borrados hoy).
// Después: si la tabla responde con técnicos para esa región, la lista sale
// SOLO de la tabla (activos). Si la tabla no responde o no tiene a nadie de
// esa región (hoy SW Florida no tiene ninguno), queda la lista fija como hoy,
// para no dejar a nadie sin poder entrar.
// La entrada con PIN, el cambio de PIN y todo lo demás quedan igual.
// No toca trabajos, ni la tabla, ni las otras pantallas.
// ============================================================================
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const REL = 'src/features/auth/pages/LoginPage.tsx';
const DATA = 'src/legacy/data.ts';
const BACKUP = path.join(ROOT, 'gfs-backup', 'LoginPage.tsx.loginlista.bak');
const MARK = 'GFS — lista de entrada solo desde technicians';

// SECCIÓN 0 — Revertir
if (process.argv.includes('--revert')) {
  if (!fs.existsSync(BACKUP)) { console.log('⚠️  No hay copia (no se tocó).'); process.exit(0); }
  fs.copyFileSync(BACKUP, path.join(ROOT, REL));
  console.log('↩️  Restaurado ' + REL);
  process.exit(0);
}

// SECCIÓN 1 — Consulta para ver quién de la lista fija de Miami no está en la tabla
const dataFile = path.join(ROOT, DATA);
if (fs.existsSync(dataFile)) {
  const d = fs.readFileSync(dataFile, 'utf8');
  const m = d.match(/const TECHS_MIAMI[^=]*=\s*\[([\s\S]*?)\];/);
  if (m) {
    const ids = [...m[1].matchAll(/id\s*:\s*["']([^"']+)["']/g)].map(x => x[1]);
    console.log('\n🗄 SQL EDITOR DE SUPABASE — quién de la lista fija de Miami dejaría de salir:');
    console.log("select x.id from unnest(array[" + ids.map(i => "'" + i + "'").join(',') + "]) as x(id)\n" +
      "where not exists (select 1 from public.technicians t where t.id = x.id and t.region = 'miami' and t.active)\norder by 1;\n");
  }
}
if (process.argv.includes('--ver')) process.exit(0);

// SECCIÓN 2 — Comprobaciones (si algo no encaja, no escribe nada)
const file = path.join(ROOT, REL);
if (!fs.existsSync(file)) { console.log('❌ No encuentro ' + REL + '. Corre esto en la raíz del proyecto.'); process.exit(1); }
const old = fs.readFileSync(file, 'utf8');
if (old.includes(MARK)) { console.log('ℹ️  El parche ya está aplicado. No hago nada.'); process.exit(0); }
const RE = /const techs=useMemo\(\(\)=>\{\s*if\(!dbTechs\.length\)return staticTechs;\s*const seen=new Set\(staticTechs\.map\(\(t:any\)=>String\(t\.id\)\)\);\s*const merged=\[\.\.\.staticTechs,\.\.\.dbTechs\.filter\(\(t:any\)=>!seen\.has\(String\(t\.id\)\)\)\];\s*return merged\.sort\(\(a,b\)=>String\(a\.id\)\.localeCompare\(String\(b\.id\),undefined,\{numeric:true\}\)\);\s*\},\[staticTechs,dbTechs\]\);/g;
const hits = old.match(RE) || [];
if (hits.length !== 1) { console.log('❌ No encuentro una sola vez el bloque de la lista (const techs=useMemo...). No toco nada.'); process.exit(1); }
for (const need of ["sb.from('technicians').select('id,name,region,active').eq('region',region).eq('active',true)", 'const [dbTechs,setDbTechs]', 'const staticTechs=']) {
  if (!old.includes(need)) { console.log('❌ LoginPage.tsx no es el esperado (falta: ' + need + '). No toco nada.'); process.exit(1); }
}

// SECCIÓN 3 — Bloque nuevo
const NEW_BLOCK =
"  // " + MARK + "\n" +
"  // Si la tabla trae técnicos de esta región, se usa SOLO esa lista (activos).\n" +
"  // Si no trae ninguno o falla, queda la lista fija de siempre.\n" +
"  const techs=useMemo(()=>{\n" +
"    if(!dbTechs.length)return staticTechs;\n" +
"    return [...dbTechs].sort((a,b)=>String(a.id).localeCompare(String(b.id),undefined,{numeric:true}));\n" +
"  },[staticTechs,dbTechs]);";
const idx = old.search(RE);
const lineStart = old.lastIndexOf('\n', idx) + 1;
const NEW = old.slice(0, lineStart) + NEW_BLOCK + old.slice(idx + hits[0].length);

// SECCIÓN 4 — Escribir
fs.mkdirSync(path.dirname(BACKUP), { recursive: true });
fs.writeFileSync(BACKUP, old);
fs.writeFileSync(file, NEW);
console.log('✅ Listo: ' + REL + ' (copia en gfs-backup/). Ahora: npm run build. No publiques hasta probar.');
