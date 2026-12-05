import { create } from 'zustand';
import { NotificationItem } from '@/domain/entities/models';

interface RealtimeState {
  isRealtimeConnected: boolean;
  activeBedtimeAlert: NotificationItem | null;
  activeLovePing: NotificationItem | null;
  setRealtimeConnected: (connected: boolean) => void;
  showBedtimeAlert: (item: NotificationItem) => void;
  dismissBedtimeAlert: () => void;
  showLovePingBanner: (item: NotificationItem) => void;
  dismissLovePingBanner: () => void;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  isRealtimeConnected: false,
  activeBedtimeAlert: null,
  activeLovePing: null,
  setRealtimeConnected: (connected) => set({ isRealtimeConnected: connected }),
  showBedtimeAlert: (item) => set({ activeBedtimeAlert: item }),
  dismissBedtimeAlert: () => set({ activeBedtimeAlert: null }),
  showLovePingBanner: (item) => set({ activeLovePing: item }),
  dismissLovePingBanner: () => set({ activeLovePing: null }),
}));
