// GFS: activar 7164 Omar Bernton (pedido de Carlos, Jan 2)
const fs=require('fs');const P='src/config/pilot.ts',V='src/features/technician/components/VoiceNoteTools.tsx',B='gfs-backup/omar/';
if(process.argv[2]==='--revert'){fs.copyFileSync(B+'pilot.ts.bak',P);fs.copyFileSync(B+'VoiceNoteTools.bak',V);console.log('REVERTIDO OMAR');process.exit(0);}
let p=fs.readFileSync(P,'utf8'),v=fs.readFileSync(V,'utf8');
const pa="'7163', '7102', '7260']",pb="'7163', '7102', '7260', '7164']";
const va="['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260']",vb="['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164']";
const cp=p.split(pa).length-1,cv=v.split(va).length-1;console.log('pilot',cp,'voice',cv);
if(cp!==1||cv!==7){console.log('CONTEO NO COINCIDE, NADA CAMBIADO');process.exit(1);}
fs.mkdirSync(B,{recursive:true});fs.writeFileSync(B+'pilot.ts.bak',p);fs.writeFileSync(B+'VoiceNoteTools.bak',v);
p=p.replace(pa,pb+" /* GFS: 7164 Omar Bernton (Jan 2) */");
v=v.split(va).join(vb);fs.writeFileSync(P,p);fs.writeFileSync(V,v);
console.log('PARCHE OMAR OK', (fs.readFileSync(V,'utf8').split("'7164'").length-1), (fs.readFileSync(P,'utf8').split("'7164'").length-1));
