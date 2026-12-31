import type { CyberThreatArc } from '@/services/types';

export interface CyberArcDatum {
  id: string;
  threat: CyberThreatArc;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  color: [string, string];
  stroke: number;
}

export function getCyberSeverityColor(sev: CyberThreatArc['severity']): string {
  if (sev === 'critical') return '#f43f5e';
  if (sev === 'high') return '#f59e0b';
  return '#a855f7';
}

export function buildCyberArcs(
  threats: CyberThreatArc[],
  enabled: boolean
): CyberArcDatum[] {
  if (!enabled) return [];
  return threats.map((t) => {
    const col = getCyberSeverityColor(t.severity);
    return {
      id: t.id,
      threat: t,
      startLat: t.startLat,
      startLng: t.startLng,
      endLat: t.endLat,
      endLng: t.endLng,
      color: ['rgba(168, 85, 247, 0.25)', col],
      stroke: t.severity === 'critical' ? 0.85 : 0.55,
    };
  });
}
