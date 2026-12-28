// GFS — cierre sin error de duplicado (Dec 28). Deshacer: node gfs-cierre-dup.cjs --revert
const fs=require('fs');const F='src/features/technician/pages/TechPortal.tsx';const B='gfs-backup/cierre-dup';
if(process.argv.includes('--revert')){fs.copyFileSync(B+'/TechPortal.bak',F);console.log('REVERTIDO cierre-dup');process.exit(0);}
fs.mkdirSync(B,{recursive:true});if(!fs.existsSync(B+'/TechPortal.bak'))fs.copyFileSync(F,B+'/TechPortal.bak');
let t=fs.readFileSync(F,'utf8');
const a="const insertCompleted=await sb.from('completed_jobs').insert({";
const re=/(const insertCompleted=await sb\.from\('completed_jobs'\))\.insert\(\{([\s\S]*?region:tech\.region\|\|job\.region\|\|''\s*\n\s*)\}\);/;
const n1=t.split(a).length-1;
if(n1!==1){console.log('ABORT ancla='+n1);process.exit(1);}
if(!re.test(t)){console.log('ABORT bloque no encontrado');process.exit(1);}
t=t.replace(re,(m,p1,body)=>p1+"\n        // GFS CIERRE: upsert por route_id (si el cierre corre dos veces no da error de duplicado)\n        .upsert({"+body+"},{onConflict:'route_id'});");
fs.writeFileSync(F,t);
console.log('OK cierre-dup upsert='+(t.match(/onConflict:'route_id'/g)||[]).length+' insertViejo='+(t.split(a).length-1));
