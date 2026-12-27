// ============================================================
// TERMINAL DE BOLT — gfs-pilot-audio-patch.cjs
// Piloto 9001: nota de voz en iPhone.
//  1) Nunca sube un audio vacío: avisa y pide grabar otra vez.
//  2) Graba en pedazos de 1 s (start(1000)) para que el iPhone entregue el audio.
//  3) En iPhone/iPad graba SIN dictado a la vez (Safari le daba el micrófono al dictado).
// Solo cambia VoiceNoteTools.tsx y solo para el técnico 9001.
// Uso:    node gfs-pilot-audio-patch.cjs
// Revert: node gfs-pilot-audio-patch.cjs --revert
// ============================================================
const fs = require('fs');
const F = 'src/features/technician/components/VoiceNoteTools.tsx';
const BAK = 'gfs-backup/VoiceNoteTools.tsx.audio9001.bak';
const NL = String.fromCharCode(10);

// ---------- Revert ----------
if (process.argv.includes('--revert')) {
  if (!fs.existsSync(BAK)) { console.log('No hay backup'); process.exit(1); }
  fs.writeFileSync(F, fs.readFileSync(BAK));
  console.log('Revertido: VoiceNoteTools.tsx como antes');
  process.exit(0);
}

// ---------- Anclas ----------
const old = fs.readFileSync(F, 'utf8');
if (old.includes('GFS PILOTO 9001 audio')) { console.log('Ya aplicado'); process.exit(0); }
const A1 = 'const attachAudio = async (blob: Blob | null = audioBlob) => {';
const A2 = 'recorder.start();';
const A3 = 'const ok = startRecognition(true);';
const cnt = (a) => old.split(a).length - 1;
if (cnt(A1) !== 1 || cnt(A2) !== 1 || cnt(A3) !== 1) {
  console.log('Ancla no unica', cnt(A1), cnt(A2), cnt(A3));
  process.exit(1);
}

// ---------- Reemplazos ----------
const R1 = A1 + NL +
  '    // GFS PILOTO 9001 audio — no subir audio vacío' + NL +
  "    if (String(techId) === '9001' && blob && blob.size < 1000) {" + NL +
  "      flash(es ? '⚠️ El audio salió vacío y no se subió. Graba otra vez.' : '⚠️ The audio came out empty and was not uploaded. Record again.');" + NL +
  '      return;' + NL +
  '    }';

const R2 = "if (String(techId) === '9001') recorder.start(1000); else recorder.start();";

const R3 = '// GFS PILOTO 9001 audio — en iPhone/iPad no se dicta mientras se graba' + NL +
  "      const gfsUA = navigator.userAgent || '';" + NL +
  "      const gfsIOS = String(techId) === '9001' && (/iPhone|iPad|iPod/i.test(gfsUA) || (/Macintosh/i.test(gfsUA) && (navigator as any).maxTouchPoints > 1));" + NL +
  "      if (gfsIOS) flash(es ? 'Grabando audio. En iPhone el texto se agrega después.' : 'Recording audio. On iPhone the text is added afterward.');" + NL +
  '      const ok = gfsIOS ? true : startRecognition(true);';

// ---------- Aplicar con backup ----------
fs.mkdirSync('gfs-backup', { recursive: true });
fs.writeFileSync(BAK, old);
const out = old.replace(A1, () => R1).replace(A2, () => R2).replace(A3, () => R3);
fs.writeFileSync(F, out);
console.log('Aplicado OK: audio piloto 9001');
