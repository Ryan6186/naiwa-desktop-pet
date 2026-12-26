import type {
  MotivationDashboardResponse,
  MotivationPreferences,
  StudyPetEvent,
} from './types';

type PetEventListener = (event: StudyPetEvent) => void;
type PrefsListener = (prefs: MotivationPreferences) => void;
type DashboardListener = (dashboard: MotivationDashboardResponse) => void;

const petListeners = new Set<PetEventListener>();
const prefsListeners = new Set<PrefsListener>();
const dashboardListeners = new Set<DashboardListener>();

export function emitPetEvent(event: StudyPetEvent): void {
  for (const listener of petListeners) {
    try {
      listener(event);
    } catch {
      // Never let a companion listener crash host workflows
    }
  }
}

export function subscribePetEvent(listener: PetEventListener): () => void {
  petListeners.add(listener);
  return () => {
    petListeners.delete(listener);
  };
}

export function emitMotivationPrefsChanged(prefs: MotivationPreferences): void {
  for (const listener of prefsListeners) {
    try {
      listener(prefs);
    } catch {
      // Ignore
    }
  }
}

export function subscribeMotivationPrefsChanged(listener: PrefsListener): () => void {
  prefsListeners.add(listener);
  return () => {
    prefsListeners.delete(listener);
  };
}

export function emitMotivationDashboardChanged(dashboard: MotivationDashboardResponse): void {
  for (const listener of dashboardListeners) {
    try {
      listener(dashboard);
    } catch {
      // Ignore
    }
  }
}

export function subscribeMotivationDashboardChanged(listener: DashboardListener): () => void {
  dashboardListeners.add(listener);
  return () => {
    dashboardListeners.delete(listener);
  };
}
