const fs=require('fs');const [f,a,b,w]=process.argv.slice(2);const L=fs.readFileSync(f,'utf8').split('\n');
for(let i=+a-1;i<Math.min(+b,L.length);i++)console.log((i+1)+'|'+L[i].replace(/^\s+/,m=>' '.repeat(Math.min(m.length,6))).slice(0,+w||118));
