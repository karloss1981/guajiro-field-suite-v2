// ============================================================================
// PILOT ACCESS — Regla piloto de Carlos (2026-12-10/11)
// Toda funcionalidad NUEVA se prueba SOLO en el perfil del técnico piloto
// (Carlos, id "9001") durante ~1 semana. Los demás técnicos NO deben ver
// ningún cambio hasta que Carlos dé su visto bueno expreso.
// Usa isPilotTech(techId) como guardia en cada feature nueva.
// ============================================================================

export const PILOT_TECH_IDS: string[] = ['9001', 'I0CB']; // Carlos: 9001 -> I0CB (Dec 28)

export function isPilotTech(techId: string | number | null | undefined): boolean {
  if (techId === null || techId === undefined) return false;
  return PILOT_TECH_IDS.includes(String(techId));
}

// GFS WHATSAPP — Cierre + compartir en WhatsApp: piloto + técnicos que Carlos habilita.
// Dec 28: Carlos habilitó a Rayner Hernandez (6017) de forma permanente.
export const WHATSAPP_TECH_IDS: string[] = [...PILOT_TECH_IDS, '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'] /* GFS: resto de tecnicos activos (Jan 2) */ /* GFS: 8723 Onil Perez, 7270 Julio Florez (Jan 2) */ /* GFS: 7164 Omar Bernton (Jan 2) */ /* GFS: 7163 Alberto Amaya, 7102 Yandy Gonzalez, 7260 Anier Villar (Jan 2) */ /* GFS: 8807 Idan Caballero, 8799 Michel Santana (pedido de Carlos, Jan 2) */;
export function isPilotTechWhatsApp(techId: string | number | null | undefined): boolean {
  return WHATSAPP_TECH_IDS.includes(String(techId));
}
