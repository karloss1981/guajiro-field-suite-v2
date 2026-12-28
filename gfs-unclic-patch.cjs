// gfs-unclic-patch.cjs — WhatsApp en un solo toque + etiqueta de nota obligatoria
// Uso: node gfs-unclic-patch.cjs        (aplica)
//      node gfs-unclic-patch.cjs --revert (deshace)
const fs = require('fs');
const VN = 'src/features/technician/components/VoiceNoteTools.tsx';
const TJC = 'src/features/technician/components/TechJobCard.tsx';
const BK = 'gfs-backup/unclic';
if (process.argv.includes('--revert')) {
  fs.copyFileSync(BK + '/voice.bak', VN); fs.copyFileSync(BK + '/tjc.bak', TJC);
  console.log('REVERTIDO'); process.exit(0);
}
fs.mkdirSync(BK, { recursive: true });
let v = fs.readFileSync(VN, 'utf8'); let t = fs.readFileSync(TJC, 'utf8');
if (!fs.existsSync(BK + '/voice.bak')) fs.writeFileSync(BK + '/voice.bak', v);
if (!fs.existsSync(BK + '/tjc.bak')) fs.writeFileSync(BK + '/tjc.bak', t);

// ---------- 1) shareAll: un solo toque ----------
const a = v.indexOf('  const shareAll = async () => {');
const b = v.indexOf('  const shareBatch = async');
if (a < 0 || b < 0 || b < a) { console.log('ERR shareAll'); process.exit(1); }
const nuevo = `  // WHATSAPP EN UN SOLO TOQUE: texto + todas las fotos + video + audio en una sola hoja de compartir.
  // Si el teléfono no acepta todo junto, manda fotos y video con el texto y deja el audio en un botón aparte.
  const shareAll = async () => {
    const nav: any = navigator as any;
    try { navigator.clipboard?.writeText(text).catch(() => {}); } catch { /* noop */ }
    if (!files.length) { shareTextOnly(); return; }
    const img = files.filter(f => (f.type || '').startsWith('image/'));
    const vid = files.filter(f => (f.type || '').startsWith('video/'));
    const aud = files.filter(f => (f.type || '').startsWith('audio/'));
    const rest = files.filter(f => !img.includes(f) && !vid.includes(f) && !aud.includes(f));
    const todo = [...img, ...vid, ...aud, ...rest];
    const can = (fs: File[]) => { try { return !nav.canShare || nav.canShare({ files: fs, text }); } catch { return false; } };
    let enviar = todo; let quedan: File[] = [];
    if (!can(todo)) { enviar = [...img, ...vid]; quedan = [...aud, ...rest]; }
    if (!nav.share || !enviar.length || !can(enviar)) {
      setBatches(gfsShareParts(files, BATCH)); setSentBatches([]);
      setMsg(es ? 'Tu teléfono no deja mandar todo junto. Toca cada botón verde y escoge el mismo grupo.' : 'Your phone cannot send everything at once. Tap each green button and pick the same group.');
      return;
    }
    try {
      await nav.share({ files: enviar, text });
      if (quedan.length) {
        setBatches(gfsShareParts(quedan, BATCH)); setSentBatches([]);
        setMsg(es ? 'Fotos y video enviados. Falta la nota de voz: toca el botón verde.' : 'Photos and video sent. Voice note left: tap the green button.');
      } else markShared('all');
    } catch (e: any) {
      if (e?.name === 'AbortError') { setMsg(es ? 'No se compartió. Toca otra vez y escoge tu grupo.' : 'Not shared. Tap again and pick your group.'); return; }
      setBatches(gfsShareParts(files, BATCH)); setSentBatches([]);
      setMsg((es ? 'No se pudo mandar todo junto: ' : 'Could not send everything at once: ') + (e?.message || e));
    }
  };

`;
v = v.slice(0, a) + nuevo + v.slice(b);

// ---------- 2) Pantalla final: plan B por partes ----------
const okTxt = "Compartido. Revisa que llegó a tu grupo.' : 'Shared. Check that it reached your group.'}</div>";
if (!v.includes(okTxt)) { console.log('ERR okTxt'); process.exit(1); }
v = v.replace(okTxt, okTxt + `
            <button onClick={() => { setBatches(gfsShareParts(files, BATCH)); setSentBatches([]); setMsg(''); setStage('ready'); }} style={{ background: 'none', border: 'none', color: '#8aa0c8', fontSize: 12, margin: '0 0 8px', cursor: 'pointer', textDecoration: 'underline' }}>
              {es ? '¿Faltó algo o llegó como archivo? Mandar por partes' : 'Something missing? Send in parts'}
            </button>`);

// ---------- 3) Etiqueta de la nota ----------
const n1 = (t.match(/Nota del trabajo \(opcional\)/g) || []).length;
t = t.split('Nota del trabajo (opcional)').join('Nota del trabajo (obligatoria)').split('Job note (optional)').join('Job note (required)');

fs.writeFileSync(VN, v); fs.writeFileSync(TJC, t);
console.log('OK unclic: oneShare=' + (v.includes("nav.share({ files: enviar, text })") ? 1 : 0) + ' planB=' + (v.includes('Mandar por partes') ? 1 : 0) + ' label=' + n1 + ' textoSolo=' + (v.includes('nav.share({ text })') ? 1 : 0));
