import { create } from 'zustand';
import { ApkDownloadProgress, AppUpdateCheckResult } from '@/domain/entities/models';

const INITIAL_PROGRESS: ApkDownloadProgress = {
  status: 'IDLE',
  progressPercent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  errorMessage: null,
};

interface UpdateState {
  lastCheck: AppUpdateCheckResult | null;
  modalVisible: boolean;
  dismissedVersionCode: number | null;
  downloadProgress: ApkDownloadProgress;
  statusMessage: string | null;
  setLastCheck: (result: AppUpdateCheckResult, openIfAvailable?: boolean) => void;
  openModal: () => void;
  dismissModal: () => void;
  setDownloadProgress: (progress: ApkDownloadProgress) => void;
  setStatusMessage: (msg: string | null) => void;
  resetDownloadState: () => void;
}

export const useUpdateStore = create<UpdateState>((set) => ({
  lastCheck: null,
  modalVisible: false,
  dismissedVersionCode: null,
  downloadProgress: INITIAL_PROGRESS,
  statusMessage: null,
  setLastCheck: (result, openIfAvailable = true) =>
    set((state) => {
      const shouldAutoOpen =
        openIfAvailable &&
        result.updateAvailable &&
        (result.latest.mandatory || state.dismissedVersionCode !== result.latest.latestVersionCode);
      return {
        lastCheck: result,
        modalVisible: shouldAutoOpen ? true : state.modalVisible,
      };
    }),
  openModal: () => set({ modalVisible: true }),
  dismissModal: () =>
    set((state) => ({
      modalVisible: false,
      dismissedVersionCode: state.lastCheck?.latest.latestVersionCode ?? state.dismissedVersionCode,
    })),
  setDownloadProgress: (progress) => set({ downloadProgress: progress }),
  setStatusMessage: (msg) => set({ statusMessage: msg }),
  resetDownloadState: () => set({ downloadProgress: INITIAL_PROGRESS, statusMessage: null }),
}));
