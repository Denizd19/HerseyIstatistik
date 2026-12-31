import { create } from 'zustand';
import type { DiseaseId, LayerSourceMode } from '@/services/types';

export interface EpidemicStoreState {
  isEnabled: boolean;
  selectedDisease: DiseaseId;
  selectedCountryIso: string | null;
  sourceStatus: LayerSourceMode;
  toggleLayer: () => void;
  setEnabled: (enabled: boolean) => void;
  setDisease: (disease: DiseaseId) => void;
  setSelectedCountryIso: (iso: string | null) => void;
  setSourceStatus: (mode: LayerSourceMode) => void;
}

export const useEpidemicStore = create<EpidemicStoreState>((set) => ({
  isEnabled: false,
  selectedDisease: 'malaria',
  selectedCountryIso: null,
  sourceStatus: 'cache',

  toggleLayer: () =>
    set((state) => ({
      isEnabled: !state.isEnabled,
      selectedCountryIso: state.isEnabled ? null : state.selectedCountryIso,
    })),

  setEnabled: (enabled) =>
    set((state) => ({
      isEnabled: enabled,
      selectedCountryIso: enabled ? state.selectedCountryIso : null,
    })),

  setDisease: (disease) =>
    set({
      selectedDisease: disease,
      selectedCountryIso: null,
    }),

  setSelectedCountryIso: (iso) => set({ selectedCountryIso: iso }),

  setSourceStatus: (mode) => set({ sourceStatus: mode }),
}));
