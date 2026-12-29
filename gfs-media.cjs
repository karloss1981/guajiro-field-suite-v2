const fs=require('fs');const F='src/features/technician/components/VoiceNoteTools.tsx';const B='gfs-backup/media/VoiceNoteTools.bak';
if(process.argv.includes('--revert')){fs.copyFileSync(B,F);console.log('REVERTIDO');process.exit(0)}
let s=fs.readFileSync(F,'utf8');
const A="let enviar = todo; let quedan: File[] = [];";
const C="if (!can(todo)) { enviar = [...img, ...vid]; quedan = [...aud, ...rest]; }";
if(s.split(A).length!==2||s.split(C).length!==2){console.log('NO ENCONTRADO, nada cambiado');process.exit(1)}
fs.mkdirSync('gfs-backup/media',{recursive:true});if(!fs.existsSync(B))fs.copyFileSync(F,B);
s=s.replace(A,"// GFS MEDIA: en iPhone, si va un audio mezclado, WhatsApp manda TODO como documento.\n    // Fotos y videos salen solos (álbum en el chat); los audios quedan en su propio botón verde.\n    let enviar = [...img, ...vid]; let quedan: File[] = [...aud, ...rest];");
s=s.replace(C,"if (!enviar.length) { enviar = todo; quedan = []; }");
fs.writeFileSync(F,s);console.log('PARCHE MEDIA OK');
