const fs=require('fs');const P='src/config/pilot.ts',V='src/features/technician/components/VoiceNoteTools.tsx',D='gfs-backup/idan-michel';
if(process.argv.includes('--revert')){fs.copyFileSync(D+'/pilot.ts.bak',P);fs.copyFileSync(D+'/VoiceNoteTools.bak',V);console.log('REVERTIDO');process.exit(0)}
let p=fs.readFileSync(P,'utf8'),v=fs.readFileSync(V,'utf8');
const A="[...PILOT_TECH_IDS, '6017']",B="['9001', 'I0CB', '6017']";
const na=p.split(A).length-1,nb=v.split(B).length-1;console.log('pilot',na,'voice',nb);
if(na!==1||nb!==7){console.log('NO COINCIDE, nada cambiado');process.exit(1)}
fs.mkdirSync(D,{recursive:true});if(!fs.existsSync(D+'/pilot.ts.bak'))fs.copyFileSync(P,D+'/pilot.ts.bak');if(!fs.existsSync(D+'/VoiceNoteTools.bak'))fs.copyFileSync(V,D+'/VoiceNoteTools.bak');
p=p.replace(A,"[...PILOT_TECH_IDS, '6017', '8807', '8799'] /* GFS: 8807 Idan Caballero, 8799 Michel Santana (pedido de Carlos, Jan 2) */");
v=v.split(B).join("['9001', 'I0CB', '6017', '8807', '8799']");
fs.writeFileSync(P,p);fs.writeFileSync(V,v);console.log('PARCHE IDAN/MICHEL OK');
