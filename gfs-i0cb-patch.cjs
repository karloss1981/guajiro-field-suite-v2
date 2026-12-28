// ============================================================
// TERMINAL DE BOLT — gfs-i0cb-patch.cjs
// Cambia el número de técnico de Carlos de 9001 a I0CB en el código.
// El piloto acepta 9001 e I0CB mientras dura el cambio en la base.
// Uso: node gfs-i0cb-patch.cjs   |   deshacer: node gfs-i0cb-patch.cjs --revert
// ============================================================
const fs=require('fs');
const BK='gfs-backup/i0cb';
const F={
 pilot:'src/config/pilot.ts',
 voice:'src/features/technician/components/VoiceNoteTools.tsx',
 photo:'src/features/technician/components/InlineTechPhotoManager.tsx',
 data:'src/legacy/data.ts'
};
// ---- Deshacer ----
if(process.argv.includes('--revert')){
 for(const k in F){const b=BK+'/'+k+'.bak'; if(fs.existsSync(b)){fs.copyFileSync(b,F[k]);console.log('restaurado',F[k])}}
 process.exit(0);
}
// ---- Copias de seguridad (solo la primera vez) ----
fs.mkdirSync(BK,{recursive:true});
for(const k in F){const b=BK+'/'+k+'.bak'; if(!fs.existsSync(b)) fs.copyFileSync(F[k],b)}
// ---- Reemplazos exactos, con conteo ----
function rep(file,from,to,min){let s=fs.readFileSync(file,'utf8'); const n=s.split(from).length-1; if(n<min){console.log('FALLO',file,'esperaba',min,'hay',n);process.exit(1)} s=s.split(from).join(to); fs.writeFileSync(file,s); console.log('OK',file,n)}
const PIL="['9001', 'I0CB'].includes(String(techId))";
let p=fs.readFileSync(F.pilot,'utf8');
if(!p.includes("'I0CB'")) rep(F.pilot,"PILOT_TECH_IDS: string[] = ['9001'];","PILOT_TECH_IDS: string[] = ['9001', 'I0CB']; // Carlos: 9001 -> I0CB (Dec 28)",1);
rep(F.voice,"String(techId) === '9001'",PIL,7);
rep(F.photo,"String(techId) === '9001'",PIL,1);
rep(F.data,'{id:"9001",name:"Carlos Perez",region:"miami"}','{id:"I0CB",name:"Carlos Perez",region:"miami"}',1);
console.log('LISTO');
