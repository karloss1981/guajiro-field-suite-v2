// ============================================================
// TERMINAL DE BOLT — gfs-pilot-fotos-patch.cjs
// Piloto 9001: fotos de 100–110 KB, calidad alta, 1280 px.
// Solo cambia InlineTechPhotoManager.tsx y solo para el técnico 9001.
// Uso:    node gfs-pilot-fotos-patch.cjs
// Revert: node gfs-pilot-fotos-patch.cjs --revert
// ============================================================
const fs = require('fs');
const F = 'src/features/technician/components/InlineTechPhotoManager.tsx';
const BAK = 'gfs-backup/InlineTechPhotoManager.tsx.fotos9001.bak';
const NL = String.fromCharCode(10);

// ---------- Revert ----------
if (process.argv.includes('--revert')) {
  if (!fs.existsSync(BAK)) { console.log('No hay backup'); process.exit(1); }
  fs.writeFileSync(F, fs.readFileSync(BAK));
  console.log('Revertido: InlineTechPhotoManager.tsx como antes');
  process.exit(0);
}

// ---------- Anclas ----------
const old = fs.readFileSync(F, 'utf8');
if (old.includes('gfsPilotCompress')) { console.log('Ya aplicado'); process.exit(0); }
const A1 = 'function InlineTechPhotoManager(';
const A2 = 'compressedFile = await imageCompression(source, {';
const c1 = old.split(A1).length - 1;
const c2 = old.split(A2).length - 1;
if (c1 !== 1 || c2 !== 1) { console.log('Ancla no unica', c1, c2); process.exit(1); }

// ---------- Función piloto ----------
const FN = [
  '// ------------------------------------------------------------',
  '// PILOTO 9001 — compresión de fotos 100–110 KB (solo técnico 9001)',
  '// Reduce a 1280 px y baja la calidad poco a poco (0.95 → 0.50) hasta',
  '// quedar en 110 KB o menos. Solo achica si ni con 0.50 entra.',
  '// ------------------------------------------------------------',
  'const GFS_PILOT_MAX_BYTES = 110 * 1024;',
  'async function gfsPilotCompress(source) {',
  '  const legacy = () => imageCompression(source, { maxSizeMB: 0.1, maxWidthOrHeight: 1280, useWebWorker: true, fileType: \'image/jpeg\', initialQuality: 0.7 });',
  '  try {',
  '    const base = await imageCompression(source, { maxSizeMB: 20, maxWidthOrHeight: 1280, useWebWorker: true, fileType: \'image/jpeg\', initialQuality: 0.95 });',
  '    const bmp = await createImageBitmap(base);',
  '    const canvas = document.createElement(\'canvas\');',
  '    canvas.width = bmp.width;',
  '    canvas.height = bmp.height;',
  '    const ctx = canvas.getContext(\'2d\', { alpha: false });',
  '    ctx.fillStyle = \'#ffffff\';',
  '    ctx.fillRect(0, 0, canvas.width, canvas.height);',
  '    ctx.drawImage(bmp, 0, 0);',
  '    if (bmp.close) bmp.close();',
  '    const enc = (q) => new Promise((res) => canvas.toBlob(res, \'image/jpeg\', q));',
  '    let best = null;',
  '    for (let q = 0.95; q >= 0.5; q = Math.round((q - 0.03) * 100) / 100) {',
  '      const b = await enc(q);',
  '      if (b && b.size <= GFS_PILOT_MAX_BYTES) { best = b; break; }',
  '    }',
  '    if (!best) {',
  '      // Último recurso: achicar con el método de siempre',
  '      return imageCompression(source, { maxSizeMB: 0.105, maxWidthOrHeight: 1280, useWebWorker: true, fileType: \'image/jpeg\', initialQuality: 0.6 });',
  '    }',
  '    const name = (source.name || \'photo\').replace(/\\.[^.]+$/, \'\') + \'.jpg\';',
  '    return new File([best], name, { type: \'image/jpeg\', lastModified: Date.now() });',
  '  } catch (err) {',
  '    console.warn(\'[gfsPilotCompress] fallback:\', err);',
  '    return legacy();',
  '  }',
  '}',
  '',
  '',
].join(NL);

const REP2 = "compressedFile = String(techId) === '9001'" + NL +
  '            ? await gfsPilotCompress(source)' + NL +
  '            : await imageCompression(source, {';

// ---------- Aplicar con backup ----------
fs.mkdirSync('gfs-backup', { recursive: true });
fs.writeFileSync(BAK, old);
const out = old.replace(A1, () => FN + A1).replace(A2, () => REP2);
fs.writeFileSync(F, out);
console.log('Aplicado OK: fotos 100-110 KB solo para 9001');
