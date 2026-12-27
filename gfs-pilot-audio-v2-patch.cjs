// ============================================================
// TERMINAL DE BOLT — gfs-pilot-audio-v2-patch.cjs
// Piloto 9001: nota de voz SOLO AUDIO (decisión de Carlos, Dec 26):
//  1) Nunca sube un audio vacío: avisa y pide grabar otra vez.
//  2) Graba en pedazos de 1 s (start(1000)) para que el iPhone entregue el audio.
//  3) Sin dictado ni transcripción: se quitan botones y cuadro de texto.
//     Las notas se escriben a mano en el campo de notas del trabajo.
// Los demás técnicos siguen igual. Solo cambia VoiceNoteTools.tsx.
// Parte siempre del archivo original (backup) aunque ya esté la v1.
// Uso:    node gfs-pilot-audio-v2-patch.cjs
// Revert: node gfs-pilot-audio-v2-patch.cjs --revert
// ============================================================
const fs = require('fs');
const F = 'src/features/technician/components/VoiceNoteTools.tsx';
const BAK = 'gfs-backup/VoiceNoteTools.tsx.audio9001.bak';
const NL = String.fromCharCode(10);
const P = "String(techId) === '9001'";

// ---------- Revert ----------
if (process.argv.includes('--revert')) {
  if (!fs.existsSync(BAK)) { console.log('No hay backup'); process.exit(1); }
  fs.writeFileSync(F, fs.readFileSync(BAK));
  console.log('Revertido: VoiceNoteTools.tsx como antes');
  process.exit(0);
}

// ---------- Base: siempre el original ----------
const cur = fs.readFileSync(F, 'utf8');
if (cur.includes('GFS PILOTO 9001 solo audio')) { console.log('Ya aplicado v2'); process.exit(0); }
let old;
if (cur.includes('GFS PILOTO 9001 audio')) {
  if (!fs.existsSync(BAK)) { console.log('Falta backup del original'); process.exit(1); }
  old = fs.readFileSync(BAK, 'utf8');
} else {
  old = cur;
}

// ---------- Anclas ----------
const A1 = 'const attachAudio = async (blob: Blob | null = audioBlob) => {';
const A2 = 'recorder.start();';
const A3 = 'const ok = startRecognition(true);';
const A4 = "es ? 'Nota de voz + transcripción · dictado (piloto)' : 'Voice note + transcript · dictation (pilot)'";
const A5 = "es ? 'Audio + texto adjuntos' : 'Audio + text attached'";
const A6 = '{/* Texto: transcripción del audio o dictado */}';
const A7 = '{msg && <div';
const cnt = (a) => old.split(a).length - 1;
const bad = [A1, A2, A3, A4, A5, A6].filter((a) => cnt(a) !== 1);
if (bad.length) { console.log('Ancla no unica:', bad.map((a) => a.slice(0, 40) + ' x' + cnt(a)).join(' | ')); process.exit(1); }
const i6 = old.indexOf(A6);
const i7 = old.indexOf(A7, i6);
if (i7 < 0) { console.log('Falta ancla del mensaje despues del texto'); process.exit(1); }

// ---------- Reemplazos ----------
const R1 = A1 + NL +
  '    // GFS PILOTO 9001 solo audio — no subir audio vacío' + NL +
  '    if (' + P + " && blob && blob.size < 1000) {" + NL +
  "      flash(es ? '⚠️ El audio salió vacío y no se subió. Graba otra vez.' : '⚠️ The audio came out empty and was not uploaded. Record again.');" + NL +
  '      return;' + NL +
  '    }';
const R2 = 'if (' + P + ') recorder.start(1000); else recorder.start();';
const R3 = 'const ok = ' + P + ' ? true : startRecognition(true); // GFS PILOTO 9001 solo audio: sin dictado';
const R4 = P + " ? (es ? 'Nota de voz (piloto)' : 'Voice note (pilot)') : (" + A4 + ')';
const R5 = P + " ? (es ? 'Audio adjunto' : 'Audio attached') : (" + A5 + ')';
const HINT9001 = '{' + P + " && <div style={{ fontSize: 10, color: '#8aa0c8', marginTop: 6 }}>{es ? 'El audio se borra del servidor al cierre del día. Escribe tus notas en el campo de notas del trabajo. Al darle Done o Not Done te sale el paso para compartir en WhatsApp.' : 'The audio is deleted from the server at day close. Write your notes in the job notes field. After Done or Not Done you get the step to share on WhatsApp.'}</div>}";

// Bloque de texto (dictado + transcripción + aviso) solo para quien no es 9001
let out = old.slice(0, i6) +
  '{!(' + P + ') && (<>' + NL + '      ' + A6 +
  old.slice(i6 + A6.length, i7) +
  '</>)}' + NL + '      ' + HINT9001 + NL + '      ' +
  old.slice(i7);

out = out.replace(A1, () => R1).replace(A2, () => R2).replace(A3, () => R3)
  .replace(A4, () => R4).replace(A5, () => R5);

// ---------- Aplicar con backup del original ----------
fs.mkdirSync('gfs-backup', { recursive: true });
if (!fs.existsSync(BAK)) fs.writeFileSync(BAK, old);
fs.writeFileSync(F, out);
console.log('Aplicado OK: nota de voz solo audio en 9001');
