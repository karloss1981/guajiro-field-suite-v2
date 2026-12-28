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
