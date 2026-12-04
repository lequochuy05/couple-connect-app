import { create } from 'zustand';
import { NotificationItem } from '@/domain/entities/models';

interface RealtimeState {
  isRealtimeConnected: boolean;
  activeBedtimeAlert: NotificationItem | null;
  setRealtimeConnected: (connected: boolean) => void;
  showBedtimeAlert: (item: NotificationItem) => void;
  dismissBedtimeAlert: () => void;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  isRealtimeConnected: false,
  activeBedtimeAlert: null,
  setRealtimeConnected: (connected) => set({ isRealtimeConnected: connected }),
  showBedtimeAlert: (item) => set({ activeBedtimeAlert: item }),
  dismissBedtimeAlert: () => set({ activeBedtimeAlert: null }),
}));
