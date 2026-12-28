// GFS — aviso de dictado por teclado bajo la nota (solo perfiles del flujo WhatsApp). Dec 28. Deshacer: node gfs-dict.cjs --revert
const fs=require('fs');const T='src/features/technician/components/TechJobCard.tsx';const B='gfs-backup/dict';
if(process.argv.includes('--revert')){fs.copyFileSync(B+'/TechJobCard.bak',T);console.log('REVERTIDO dict');process.exit(0);}
fs.mkdirSync(B,{recursive:true});if(!fs.existsSync(B+'/TechJobCard.bak'))fs.copyFileSync(T,B+'/TechJobCard.bak');
let t=fs.readFileSync(B+'/TechJobCard.bak','utf8');
const re=/\n(\s*)\{\/\* Piloto 9001: nota de voz, dictado a texto y compartir por WhatsApp\./g;
const n=(t.match(re)||[]).length;if(n!==1){console.log('ABORT nada cambiado: anclas='+n);process.exit(1);}
t=t.replace(re,(m,ind)=>`\n${ind}{/* GFS DICTADO: aviso para dictar la nota con el micrófono del teclado del iPhone */}\n${ind}{isPilotTechWhatsApp(techId)&&(<div style={{fontSize:10,color:"#8aa0c8",marginTop:4}}>{es?'🎤 Para dictar la nota: toca el cuadro y luego el micrófono del teclado del iPhone.':'🎤 To dictate the note: tap the box, then the microphone on the iPhone keyboard.'}</div>)}`+m);
fs.writeFileSync(T,t);console.log('OK dict aviso='+(t.split('GFS DICTADO').length-1));
