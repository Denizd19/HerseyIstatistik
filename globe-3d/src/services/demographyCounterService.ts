export interface DemographyAnchor {
  population: number;
  popYear: number;
  birthRate: number;
  deathRate: number;
}

export interface ComputedDemographySnapshot {
  currentPopulation: number;
  birthsToday: number;
  deathsToday: number;
  netToday: number;
  birthsPerSec: number;
  deathsPerSec: number;
  netGrowthPerSec: number;
  co2TonsToday: number;
  energyMwhToday: number;
  forestLossHaToday: number;
  waterBillionLitersToday: number;
  internetUsersNow: number;
  emailsSentToday: number;
  searchesToday: number;
  internetEnergyMwhToday: number;
}

export interface IDemographyStreamAdapter {
  computeSnapshot(anchor: DemographyAnchor, nowMs?: number): ComputedDemographySnapshot;
}

const SECONDS_PER_YEAR = 31_536_000;

// Worldometer & Internet Live Stats calibrated per-second rates
const GLOBAL_CO2_TONS_PER_SEC = 1186.3;
const GLOBAL_ENERGY_MWH_PER_SEC = 5658.4;
const GLOBAL_FOREST_LOSS_HA_PER_SEC = 0.148;
const GLOBAL_WATER_BLN_L_PER_SEC = 0.127;
const INTERNET_USERS_BASE_2025 = 5_684_390_120;
const INTERNET_USERS_BASE_MS = Date.UTC(2025, 0, 1);
const INTERNET_USERS_PER_SEC = 4.75;
const EMAILS_PER_SEC = 4_012_000;
const SEARCHES_PER_SEC = 104_500;
const INTERNET_ENERGY_MWH_PER_SEC = 95.2;

export const deterministicDemographyEngine: IDemographyStreamAdapter = {
  computeSnapshot(anchor, nowMs = Date.now()) {
    const birthsPerSec = (anchor.population * (anchor.birthRate / 1000)) / SECONDS_PER_YEAR;
    const deathsPerSec = (anchor.population * (anchor.deathRate / 1000)) / SECONDS_PER_YEAR;
    const netGrowthPerSec = birthsPerSec - deathsPerSec;

    const midYearMs = Date.UTC(anchor.popYear, 6, 1);
    const elapsedSinceAnchorSec = Math.max(0, (nowMs - midYearMs) / 1000);

    const midnight = new Date(nowMs);
    midnight.setHours(0, 0, 0, 0);
    const secToday = Math.max(0, (nowMs - midnight.getTime()) / 1000);

    const birthsToday = birthsPerSec * secToday;
    const deathsToday = deathsPerSec * secToday;

    return {
      currentPopulation: anchor.population + elapsedSinceAnchorSec * netGrowthPerSec,
      birthsToday,
      deathsToday,
      netToday: birthsToday - deathsToday,
      birthsPerSec,
      deathsPerSec,
      netGrowthPerSec,
      co2TonsToday: GLOBAL_CO2_TONS_PER_SEC * secToday,
      energyMwhToday: GLOBAL_ENERGY_MWH_PER_SEC * secToday,
      forestLossHaToday: GLOBAL_FOREST_LOSS_HA_PER_SEC * secToday,
      waterBillionLitersToday: GLOBAL_WATER_BLN_L_PER_SEC * secToday,
      internetUsersNow:
        INTERNET_USERS_BASE_2025 +
        Math.max(0, (nowMs - INTERNET_USERS_BASE_MS) / 1000) * INTERNET_USERS_PER_SEC,
      emailsSentToday: EMAILS_PER_SEC * secToday,
      searchesToday: SEARCHES_PER_SEC * secToday,
      internetEnergyMwhToday: INTERNET_ENERGY_MWH_PER_SEC * secToday,
    };
  },
};
