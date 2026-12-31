import type { DiseaseId, EpidemicDiseasePayload } from './types';

export async function fetchEpidemicData(
  disease: DiseaseId
): Promise<EpidemicDiseasePayload> {
  const res = await fetch(`/api/epidemics?disease=${encodeURIComponent(disease)}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Salgın API hatası: ${res.status}`);
  return (await res.json()) as EpidemicDiseasePayload;
}
