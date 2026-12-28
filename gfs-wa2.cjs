// GFS — WhatsApp en dos toques (texto primero, fotos debajo) + video en la pantalla de cierre. Dec 28.
// Deshacer: node gfs-wa2.cjs --revert
const fs=require('fs');
const V='src/features/technician/components/VoiceNoteTools.tsx';
const T='src/features/technician/components/TechJobCard.tsx';
const B='gfs-backup/wa2';
if(process.argv.includes('--revert')){fs.copyFileSync(B+'/VoiceNoteTools.bak',V);fs.copyFileSync(B+'/TechJobCard.bak',T);console.log('REVERTIDO wa2');process.exit(0);}
fs.mkdirSync(B,{recursive:true});
if(!fs.existsSync(B+'/VoiceNoteTools.bak'))fs.copyFileSync(V,B+'/VoiceNoteTools.bak');
if(!fs.existsSync(B+'/TechJobCard.bak'))fs.copyFileSync(T,B+'/TechJobCard.bak');
let v=fs.readFileSync(B+'/VoiceNoteTools.bak','utf8');let t=fs.readFileSync(B+'/TechJobCard.bak','utf8');
const cnt=(s,x)=>s.split(x).length-1;const err=[];
const aS="const [sentBatches, setSentBatches] = useState<number[]>([]);";
const aB="await nav.share({ files: enviar, text });";
const aC="const shareBatch = async (idx: number) => {";
const reD=/\{stage === 'ready' && !batches && \(\s*\n(\s*)<button onClick=\{shareAll\}([^>]*)>\s*\n[^\n]*\{es \? 'Compartir en WhatsApp' : 'Share on WhatsApp'\}\s*\n\s*<\/button>\s*\n(\s*)\)\}/g;
const reT=/\{isPilotTechWhatsApp\(techId\)&&\(\s*\n(\s*)<VoiceNoteTools job=\{job\} techId=\{techId\} lang=\{lang\} photos=\{jobPhotos\} onUseText=\{\(text\)=>setJobNote\(text\)\} \/>\s*\n(\s*)\)\}/g;
if(cnt(v,aS)!==1)err.push('aS='+cnt(v,aS));
if(cnt(v,aB)!==1)err.push('aB='+cnt(v,aB));
if(cnt(v,aC)!==1)err.push('aC='+cnt(v,aC));
const nD=(v.match(reD)||[]).length;if(nD!==1)err.push('D='+nD);
const nT=(t.match(reT)||[]).length;if(nT!==1)err.push('T='+nT);
if(err.length){console.log('ABORT nada cambiado: '+err.join(' '));process.exit(1);}
v=v.replace(aS,()=>aS+"\n  // GFS WA2: primero se manda el texto solo; luego fotos y videos debajo, sin texto\n  const [textSent, setTextSent] = useState(false);");
v=v.replace(aB,()=>"await nav.share({ files: enviar }); // GFS WA2: sin texto, el texto ya salió en su propio mensaje");
const fnText=`// GFS WA2: toque 1 — manda solo el texto, para que quede en su propio mensaje arriba de las fotos
  const shareText = async () => {
    const nav: any = navigator as any;
    if (!nav.share) {
      try { await nav.clipboard?.writeText(text); } catch {}
      setTextSent(true);
      setMsg(es ? 'Texto copiado. Pégalo en el grupo y luego toca Fotos y videos.' : 'Text copied. Paste it in the group, then tap Photos and videos.');
      return;
    }
    try {
      await nav.share({ text });
      if (!files.length) { markShared('text'); return; }
      setTextSent(true);
      setMsg(es ? 'Texto enviado. Ahora toca Fotos y videos y escoge el mismo grupo.' : 'Text sent. Now tap Photos and videos and pick the same group.');
    } catch (e: any) {
      if (e?.name === 'AbortError') setMsg(es ? 'No se compartió. Toca otra vez y escoge tu grupo.' : 'Not shared. Tap again and pick your group.');
      else setMsg((es ? 'No se pudo mandar el texto: ' : 'Could not send the text: ') + (e?.message || e));
    }
  };

  `;
v=v.replace(aC,()=>fnText+aC);
v=v.replace(reD,(m,ind,attrs,ind2)=>`{stage === 'ready' && !batches && !textSent && (\n${ind}<button onClick={shareText}${attrs}>\n${ind}  {es ? '1️⃣ Compartir texto' : '1️⃣ Share text'}\n${ind}</button>\n${ind2})}\n${ind2}{stage === 'ready' && !batches && textSent && (\n${ind}<button onClick={shareAll}${attrs}>\n${ind}  {es ? '2️⃣ Fotos y videos' : '2️⃣ Photos and videos'}\n${ind}</button>\n${ind2})}`);
t=t.replace(reT,(m,ind,ind2)=>`{isPilotTechWhatsApp(techId)&&(<>\n${ind}<VoiceNoteTools job={job} techId={techId} lang={lang} photos={jobPhotos} onUseText={(text)=>setJobNote(text)} />\n${ind}{/* GFS WA2: video también en la pantalla de cierre */}\n${ind}<VideoNoteTools job={job} techId={techId} lang={lang} />\n${ind2}</>)}`);
fs.writeFileSync(V,v);fs.writeFileSync(T,t);
console.log('OK wa2 shareText='+cnt(v,'onClick={shareText}')+' fotos2='+cnt(v,'2️⃣ Fotos y videos')+' sinTexto='+cnt(v,'files: enviar })')+' videoCierre='+cnt(t,'<VideoNoteTools'));
