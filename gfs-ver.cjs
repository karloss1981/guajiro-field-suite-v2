const fs=require('fs');const [f,a,b]=process.argv.slice(2);const L=fs.readFileSync(f,'utf8').split('\n');
for(let i=+a-1;i<Math.min(+b,L.length);i++)console.log((i+1)+'|'+L[i].slice(0,170));
