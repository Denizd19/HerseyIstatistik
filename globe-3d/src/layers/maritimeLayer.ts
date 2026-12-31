import type { MaritimePort, MaritimeVessel } from '@/services/types';

export function buildMaritimeVessels(
  vessels: MaritimeVessel[],
  enabled: boolean
): MaritimeVessel[] {
  return enabled ? vessels : [];
}

export function buildMaritimePorts(
  ports: MaritimePort[],
  enabled: boolean
): MaritimePort[] {
  return enabled ? ports : [];
}
