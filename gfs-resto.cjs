// GFS: activar el resto (pedido de Carlos, Jan 2): 7272 Renier, 7137 Camilo Harrison, 6053 Jorge Luis, 7235 Bernal Hernandez, 7419 Juan Guillermo Aranda, 8804 Yunior Barba, I03S Lazaro Gonzalez Cancio, I0Q2 Juan Trujillo, I0QK Arys Albernal, 7065
const fs=require('fs');const P='src/config/pilot.ts',V='src/features/technician/components/VoiceNoteTools.tsx',B='gfs-backup/resto/';
if(process.argv[2]==='--revert'){fs.copyFileSync(B+'pilot.ts.bak',P);fs.copyFileSync(B+'VoiceNoteTools.bak',V);console.log('REVERTIDO RESTO');process.exit(0);}
let p=fs.readFileSync(P,'utf8'),v=fs.readFileSync(V,'utf8');
const add=", '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065']";
const pa="'8723', '7270']",pb="'8723', '7270'"+add;
const va="'7164', '8723', '7270']",vb="'7164', '8723', '7270'"+add;
const cp=p.split(pa).length-1,cv=v.split(va).length-1;console.log('pilot',cp,'voice',cv);
if(cp!==1||cv!==7){console.log('CONTEO NO COINCIDE, NADA CAMBIADO');process.exit(1);}
fs.mkdirSync(B,{recursive:true});fs.writeFileSync(B+'pilot.ts.bak',p);fs.writeFileSync(B+'VoiceNoteTools.bak',v);
p=p.replace(pa,pb+" /* GFS: resto de tecnicos activos (Jan 2) */");
v=v.split(va).join(vb);fs.writeFileSync(P,p);fs.writeFileSync(V,v);
console.log('PARCHE RESTO OK', (fs.readFileSync(V,'utf8').split("'7065'").length-1), (fs.readFileSync(P,'utf8').split("'7065'").length-1));
