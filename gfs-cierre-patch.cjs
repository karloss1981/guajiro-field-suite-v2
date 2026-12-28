// gfs-cierre-patch.cjs — Dec 28 (Carlos): cierre de trabajos + WhatsApp
//  1. TechJobCard: Done exige nota, billing (ya existía) y mínimo 8 fotos contadas en Supabase (todos los técnicos)
//  2. TechJobCard: se quita el aviso falso «BEFORE 0 / AFTER 0» (el conteo se hace en Supabase)
//  3. TechJobCard: aviso claro «Trabajo cerrado» / «Not Done guardado» antes del paso de WhatsApp (todos)
//  4. VoiceNoteTools: WhatsApp — texto aparte; fotos, video y audio en envíos separados (piloto)
// Deshacer: node gfs-cierre-patch.cjs --revert
const fs = require('fs');
const V = 'src/features/technician/components/VoiceNoteTools.tsx';
const T = 'src/features/technician/components/TechJobCard.tsx';
const B = 'gfs-backup/cierre';
if (process.argv.includes('--revert')) {
  fs.copyFileSync(B + '/voice.bak', V); fs.copyFileSync(B + '/tjc.bak', T);
  console.log('REVERTIDO'); process.exit(0);
}
let v = fs.readFileSync(V, 'utf8'), t = fs.readFileSync(T, 'utf8');
if (v.includes('gfsShareParts') || t.includes('GFS_MIN_FOTOS_DONE')) { console.log('YA APLICADO'); process.exit(0); }
fs.mkdirSync(B, { recursive: true });
fs.writeFileSync(B + '/voice.bak', v); fs.writeFileSync(B + '/tjc.bak', t);
const fail = (m) => { console.log('FALLO: ' + m + ' (no se cambió nada)'); process.exit(1); };

// ───────────── TechJobCard ─────────────
// 1. Requisitos al cerrar Done
const reStart = /const confirmDone=async\(\)=>\{(\s*)if\(!canConfirm\)return;/;
if (!reStart.test(t)) fail('inicio de confirmDone');
t = t.replace(reStart, (m, sp) =>
  'const GFS_MIN_FOTOS_DONE=8; // CIERRE DONE: fotos mínimas (regla Comcast/ITG). Cambiar solo aquí.\n' +
  'const confirmDone=async()=>{' + sp + 'if(!canConfirm)return;' + sp +
  '// ── CIERRE DONE · requisitos (Dec 28, todos los técnicos): nota, billing y mínimo de fotos ──' + sp +
  "if(!String(jobNote||'').trim()){alert(es?'Para cerrar el trabajo necesitas escribir una nota.':'You need to write a note to close the job.');return;}" + sp +
  'let gfsFotosTotal=jobPhotos.length;' + sp +
  "if(navigator.onLine){try{const {data:gfsLive0,error:gfsLiveErr0}=await sb.from('job_photos').select('id').eq('route_id',job.id);if(!gfsLiveErr0&&gfsLive0)gfsFotosTotal=Math.max(gfsFotosTotal,gfsLive0.length);}catch{/* sigue con el conteo local */}}" + sp +
  'gfsFotosTotal+=Number((photoQueue as any)?.total||0);' + sp +
  'if(gfsFotosTotal<GFS_MIN_FOTOS_DONE){alert(es?`Por regulación de Comcast/ITG, necesitas un mínimo de ${GFS_MIN_FOTOS_DONE} fotos para cerrar el trabajo. Llevas ${gfsFotosTotal}.`:`Per Comcast/ITG regulation, you need at least ${GFS_MIN_FOTOS_DONE} photos to close the job. You have ${gfsFotosTotal}.`);return;}');

// 2. Sin aviso falso BEFORE/AFTER: se cuenta en Supabase solo para el registro
const a2 = t.indexOf('const closePhotoOk=closeBefore>0&&closeAfter>0;');
if (a2 < 0) fail('closePhotoOk');
const b2 = t.indexOf('setSaving(true);', a2);
if (b2 < 0 || b2 - a2 > 900 || !t.slice(a2, b2).includes('BEFORE:')) fail('aviso BEFORE/AFTER');
t = t.slice(0, a2) +
  "// GFS-FOTOS-RECUENTO (Dec 28): conteo real en Supabase para el registro (la lista del teléfono puede estar vieja)\n" +
  "try{const {data:gfsLive,error:gfsLiveErr}=await sb.from('job_photos').select('photo_type').eq('route_id',job.id);if(!gfsLiveErr&&gfsLive){closeBefore=Math.max(closeBefore,gfsLive.filter((p:any)=>p.photo_type==='evidence'||p.photo_type==='before'||!p.photo_type).length);closeAfter=Math.max(closeAfter,gfsLive.filter((p:any)=>p.photo_type==='pht'||p.photo_type==='after').length);}}catch{/* se queda el conteo local */}\n" +
  'const closePhotoOk=closeBefore>0&&closeAfter>0;\n' + t.slice(b2);

// 3. Aviso de trabajo cerrado antes del paso de WhatsApp
const d3 = 'if(isPilotTech(techId)&&gfsDoneOk!==false) openWhatsAppStep(job,techId,lang,gfsWaInfo); // PILOTO 9001';
if (t.split(d3).length !== 2) fail('paso WhatsApp Done');
t = t.replace(d3,
  "if(gfsDoneOk===true) alert(es?`✅ Trabajo #${job.job_id||''} cerrado.`+(isPilotTech(techId)?' Ahora el paso obligatorio: compartir en WhatsApp.':''):`✅ Job #${job.job_id||''} closed.`+(isPilotTech(techId)?' Next, required step: share on WhatsApp.':'')); // CIERRE: aviso de trabajo cerrado (Dec 28, todos)\n" + d3);
const n3 = "if(isPilotTech(techId)&&gfsNdOk!==false) openWhatsAppStep(job,techId,lang,{kind:'notdone',reason:fullReason,note:jobNote||''}); // PILOTO 9001";
if (t.split(n3).length !== 2) fail('paso WhatsApp Not Done');
t = t.replace(n3,
  "if(gfsNdOk===true) alert(es?`✅ Not Done #${job.job_id||''} guardado.`+(isPilotTech(techId)?' Ahora el paso obligatorio: compartir en WhatsApp.':''):`✅ Not Done #${job.job_id||''} saved.`+(isPilotTech(techId)?' Next, required step: share on WhatsApp.':'')); // CIERRE: aviso de Not Done guardado (Dec 28, todos)\n" + n3);

// ───────────── VoiceNoteTools (paso WhatsApp, piloto) ─────────────
const H = `// ── WHATSAPP SHARE · partes por tipo (Dec 28) ──
// En iPhone, si el texto o tipos mezclados van en el mismo envío, WhatsApp manda todo como archivos.
// El texto va solo; fotos, video y audio se comparten cada uno por separado.
function gfsShareParts(files: File[], batch: number): File[][] {
  const img = files.filter(f => (f.type || '').startsWith('image/'));
  const vid = files.filter(f => (f.type || '').startsWith('video/'));
  const aud = files.filter(f => (f.type || '').startsWith('audio/'));
  const rest = files.filter(f => !img.includes(f) && !vid.includes(f) && !aud.includes(f));
  const out: File[][] = [];
  for (let k = 0; k < img.length; k += batch) out.push(img.slice(k, k + batch));
  vid.forEach(f => out.push([f]));
  aud.forEach(f => out.push([f]));
  rest.forEach(f => out.push([f]));
  return out;
}
function gfsPartLabel(b: File[], es: any): string {
  const ty = (b[0] && b[0].type) || '';
  if (ty.startsWith('image/')) return (es ? '📷 Fotos' : '📷 Photos') + ' (' + b.length + ')';
  if (ty.startsWith('video/')) return '🎥 Video';
  if (ty.startsWith('audio/')) return es ? '🎙️ Nota de voz' : '🎙️ Voice note';
  return es ? 'Archivo' : 'File';
}

`;
const g = 'export function getWhatsAppPending';
if (v.split(g).length !== 2) fail('getWhatsAppPending');
v = v.replace(g, H + g);

const s1 = v.indexOf('const shareAll = async () => {');
const s2 = v.indexOf('const shareBatch = async', s1);
if (s1 < 0 || s2 < 0 || s2 - s1 > 2500) fail('shareAll');
const NEW_SHARE_ALL = `const shareAll = async () => {
    const nav: any = navigator as any;
    // Copia el texto sin esperar (por si hay que pegarlo a mano)
    try { navigator.clipboard?.writeText(text).catch(() => {}); } catch { /* noop */ }
    const parts = gfsShareParts(files, BATCH);
    if (!parts.length) { shareTextOnly(); return; }
    // Paso 1: el texto solo (así fotos, video y audio llegan como tales y no como archivos)
    if (nav.share) {
      try { await nav.share({ text }); }
      catch (e: any) {
        if (e?.name === 'AbortError') { setMsg(es ? 'No se compartió. Toca otra vez y escoge tu grupo.' : 'Not shared. Tap again and pick your group.'); return; }
        window.open(\`https://wa.me/?text=\${encodeURIComponent(text)}\`, '_blank');
      }
    } else {
      window.open(\`https://wa.me/?text=\${encodeURIComponent(text)}\`, '_blank');
    }
    setBatches(parts); setSentBatches([]);
    setMsg(es ? 'Texto listo. Ahora toca cada botón verde y escoge el mismo grupo.' : 'Text done. Now tap each green button and pick the same group.');
  };

  `;
v = v.slice(0, s1) + NEW_SHARE_ALL + v.slice(s2);

const sb1 = 'files: batches![idx], ...(idx === 0 ? { text } : {})';
if (v.split(sb1).length !== 2) fail('shareBatch');
v = v.replace(sb1, 'files: batches![idx]');

const reLbl = /\{es \? `Parte \$\{i \+ 1\} de \$\{batches\.length\}` : `Part \$\{i \+ 1\} of \$\{batches\.length\}`\} \(\{b\.length\}\)/;
if (!reLbl.test(v)) fail('etiqueta de partes');
v = v.replace(reLbl, '{gfsPartLabel(b, es)}');

fs.writeFileSync(T, t); fs.writeFileSync(V, v);
const c = (s, x) => s.split(x).length - 1;
console.log('OK tjc: MIN=' + c(t, 'GFS_MIN_FOTOS_DONE') + ' BEFORE:=' + c(t, 'BEFORE:') + ' cerrado=' + c(t, 'cerrado.`') +
  ' | voice: parts=' + c(v, 'gfsShareParts') + ' label=' + c(v, 'gfsPartLabel') + ' textInBatch=' + c(v, '{ text } : {}'));
