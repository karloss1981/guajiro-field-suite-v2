// GFS: activar 7163 Alberto Amaya, 7102 Yandy Gonzalez, 7260 Anier Villar (pedido de Carlos, Jan 2)
const fs=require('fs');const P='src/config/pilot.ts',V='src/features/technician/components/VoiceNoteTools.tsx',B='gfs-backup/3techs/';
if(process.argv[2]==='--revert'){fs.copyFileSync(B+'pilot.ts.bak',P);fs.copyFileSync(B+'VoiceNoteTools.bak',V);console.log('REVERTIDO 3TECHS');process.exit(0);}
let p=fs.readFileSync(P,'utf8'),v=fs.readFileSync(V,'utf8');
const pa="'6017', '8807', '8799']",pb="'6017', '8807', '8799', '7163', '7102', '7260']";
const va="['9001', 'I0CB', '6017', '8807', '8799']",vb="['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260']";
const cp=p.split(pa).length-1,cv=v.split(va).length-1;console.log('pilot',cp,'voice',cv);
if(cp!==1||cv!==7){console.log('CONTEO NO COINCIDE, NADA CAMBIADO');process.exit(1);}
fs.mkdirSync(B,{recursive:true});fs.writeFileSync(B+'pilot.ts.bak',p);fs.writeFileSync(B+'VoiceNoteTools.bak',v);
p=p.replace(pa,pb+" /* GFS: 7163 Alberto Amaya, 7102 Yandy Gonzalez, 7260 Anier Villar (Jan 2) */");
v=v.split(va).join(vb);fs.writeFileSync(P,p);fs.writeFileSync(V,v);
console.log('PARCHE 3TECHS OK', (fs.readFileSync(V,'utf8').split("'7260'").length-1), (fs.readFileSync(P,'utf8').split("'7260'").length-1));
