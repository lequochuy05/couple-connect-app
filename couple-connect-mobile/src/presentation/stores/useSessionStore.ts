import { create } from 'zustand';

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  avatarKey: string | null;
  timezone: string;
}

interface SessionState {
  isHydrated: boolean;
  isAuthenticated: boolean;
  user: SessionUser | null;
  deviceId: string | null;
  activePairId: string | null;
  partnerName: string | null;
  setHydrated: (hydrated: boolean) => void;
  setSession: (
    user: SessionUser | null,
    options?: { deviceId?: string | null; activePairId?: string | null; partnerName?: string | null },
  ) => void;
  setDeviceId: (deviceId: string | null) => void;
  setPairSummary: (activePairId: string | null, partnerName: string | null) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  isHydrated: false,
  isAuthenticated: false,
  user: null,
  deviceId: null,
  activePairId: null,
  partnerName: null,
  setHydrated: (isHydrated) => set({ isHydrated }),
  setSession: (user, options) =>
    set((prev) => ({
      user,
      isAuthenticated: user !== null,
      deviceId: options?.deviceId !== undefined ? options.deviceId : prev.deviceId,
      activePairId: options?.activePairId !== undefined ? options.activePairId : prev.activePairId,
      partnerName: options?.partnerName !== undefined ? options.partnerName : prev.partnerName,
    })),
  setDeviceId: (deviceId) => set({ deviceId }),
  setPairSummary: (activePairId, partnerName) => set({ activePairId, partnerName }),
  clearSession: () =>
    set({
      user: null,
      isAuthenticated: false,
      deviceId: null,
      activePairId: null,
      partnerName: null,
    }),
}));
