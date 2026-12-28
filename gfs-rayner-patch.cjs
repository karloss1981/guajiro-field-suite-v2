// ===============================================================
// GFS — WhatsApp de cierre para Rayner 6017 (Carlos, Dec 28, permanente)
// Agrega 6017 SOLO al flujo de cierre + compartir en WhatsApp
// (nota de voz, video, compartir). No toca fotos/compresión ni nada más.
// Deshacer: node gfs-rayner-patch.cjs --revert
// ============================================================
const fs = require('fs');
const B = 'gfs-backup/rayner';
const F = {
  pilot: 'src/config/pilot.ts',
  tjc: 'src/features/technician/components/TechJobCard.tsx',
  voice: 'src/features/technician/components/VoiceNoteTools.tsx',
};
if (process.argv.includes('--revert')) {
  for (const [k, f] of Object.entries(F)) fs.copyFileSync(`${B}/${k}.bak`, f);
  console.log('REVERTIDO rayner'); process.exit(0);
}
fs.mkdirSync(B, { recursive: true });
for (const [k, f] of Object.entries(F)) if (!fs.existsSync(`${B}/${k}.bak`)) fs.copyFileSync(f, `${B}/${k}.bak`);

// --- pilot.ts: nueva guardia solo para el flujo de WhatsApp
let p = fs.readFileSync(F.pilot, 'utf8');
if (!p.includes('isPilotTechWhatsApp')) {
  p = p.trimEnd() + `

// GFS WHATSAPP — Cierre + compartir en WhatsApp: piloto + técnicos que Carlos habilita.
// Dec 28: Carlos habilitó a Rayner Hernandez (6017) de forma permanente.
export const WHATSAPP_TECH_IDS: string[] = [...PILOT_TECH_IDS, '6017'];
export function isPilotTechWhatsApp(techId: string | number | null | undefined): boolean {
  return WHATSAPP_TECH_IDS.includes(String(techId));
}
`;
  fs.writeFileSync(F.pilot, p);
}

// --- TechJobCard: el flujo de WhatsApp usa la nueva guardia
let t = fs.readFileSync(F.tjc, 'utf8');
const nBefore = (t.match(/isPilotTech\(techId\)/g) || []).length;
t = t.replace("import { isPilotTech } from '../../../config/pilot';", "import { isPilotTechWhatsApp } from '../../../config/pilot';");
t = t.replace(/isPilotTech\(techId\)/g, 'isPilotTechWhatsApp(techId)');
fs.writeFileSync(F.tjc, t);

// --- VoiceNoteTools: misma nota de voz (solo audio) que Carlos
let v = fs.readFileSync(F.voice, 'utf8');
const nV = (v.match(/\['9001', 'I0CB'\]/g) || []).length;
v = v.replace(/\['9001', 'I0CB'\]/g, "['9001', 'I0CB', '6017']");
fs.writeFileSync(F.voice, v);

const left = (t.match(/[^W]isPilotTech[^W]/g) || []).length;
console.log(`OK rayner: guardias tjc=${nBefore} voice=${nV} importOk=${t.includes("import { isPilotTechWhatsApp }")} quedan_isPilotTech_viejo=${left}`);
