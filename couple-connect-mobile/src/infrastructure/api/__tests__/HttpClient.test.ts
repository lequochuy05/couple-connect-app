jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  const mockPost = jest.fn();
  const mockInstance = {
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
  };
  const create = jest.fn(() => mockInstance);
  return {
    __esModule: true,
    default: {
      ...actual,
      create,
      post: mockPost,
      isAxiosError: actual.isAxiosError,
    },
    AxiosError: actual.AxiosError,
    create,
    post: mockPost,
    isAxiosError: actual.isAxiosError,
  };
});

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

jest.mock('@modules/screen-time', () => ({
  clearNativeBackgroundContext: jest.fn(async () => {}),
  getAlertServiceTokens: jest.fn(async () => ({ accessToken: null, refreshToken: null })),
  refreshNativeAuthTokens: jest.fn(async () => null),
  syncNativeAuthTokens: jest.fn(async () => {}),
}));

import axios, { AxiosError } from 'axios';
import { Platform } from 'react-native';
import {
  clearNativeBackgroundContext,
  getAlertServiceTokens,
  refreshNativeAuthTokens,
} from '@modules/screen-time';
import { HttpClient } from '@/infrastructure/api/HttpClient';
import { SecureTokenStorage } from '@/infrastructure/native/SecureTokenStorage';

function createMockTokenStorage(initial: { access: string | null; refresh: string | null }) {
  const state = { ...initial };
  const storage = {
    getAccessToken: jest.fn(async () => state.access),
    getRefreshToken: jest.fn(async () => state.refresh),
    saveTokens: jest.fn(async (tokens: { accessToken: string; refreshToken: string }) => {
      state.access = tokens.accessToken;
      state.refresh = tokens.refreshToken;
    }),
    clearTokens: jest.fn(async () => {
      state.access = null;
      state.refresh = null;
    }),
    getOrCreateInstallationId: jest.fn(async () => 'inst-test'),
  };
  return { storage: storage as unknown as SecureTokenStorage, mocks: storage, state };
}

function makeAxiosStatusError(status: number): AxiosError {
  return new AxiosError(
    `Request failed with status ${status}`,
    'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      status,
      statusText: 'Error',
      headers: {},
      config: { headers: {} } as never,
      data: {},
    },
  );
}

describe('HttpClient token refresh resilience', () => {
  const mutablePlatform = Platform as { OS: string };

  beforeEach(() => {
    jest.clearAllMocks();
    mutablePlatform.OS = 'ios';
  });

  it('keeps stored tokens and does not expire session on network error or 503 during refresh', async () => {
    const { storage, mocks, state } = createMockTokenStorage({
      access: 'expired-acc',
      refresh: 'valid-ref',
    });
    const onSessionExpired = jest.fn(async () => {});
    const client = new HttpClient(storage);
    client.setSessionExpiredHandler(onSessionExpired);

    (axios.post as jest.Mock).mockRejectedValueOnce(new Error('Network Error'));
    await expect(client.refreshAccessToken('expired-acc')).resolves.toBeNull();
    expect(mocks.clearTokens).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(state.refresh).toBe('valid-ref');

    (axios.post as jest.Mock).mockRejectedValueOnce(makeAxiosStatusError(503));
    await expect(client.refreshAccessToken('expired-acc')).resolves.toBeNull();
    expect(mocks.clearTokens).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(state.refresh).toBe('valid-ref');
  });

  it('clears tokens and invokes onSessionExpired only when server rejects refresh with 401', async () => {
    const { storage, mocks } = createMockTokenStorage({
      access: 'expired-acc',
      refresh: 'revoked-ref',
    });
    const onSessionExpired = jest.fn(async () => {});
    const client = new HttpClient(storage);
    client.setSessionExpiredHandler(onSessionExpired);

    (axios.post as jest.Mock).mockRejectedValueOnce(makeAxiosStatusError(401));
    await expect(client.refreshAccessToken('expired-acc')).resolves.toBeNull();
    expect(mocks.clearTokens).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('saves rotated tokens when refresh succeeds', async () => {
    const { storage, mocks, state } = createMockTokenStorage({
      access: 'old-acc',
      refresh: 'old-ref',
    });
    const onSessionExpired = jest.fn(async () => {});
    const client = new HttpClient(storage);
    client.setSessionExpiredHandler(onSessionExpired);

    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: { accessToken: 'new-acc', refreshToken: 'new-ref' },
    });
    await expect(client.refreshAccessToken('old-acc')).resolves.toBe('new-acc');
    expect(mocks.saveTokens).toHaveBeenCalledWith({
      accessToken: 'new-acc',
      refreshToken: 'new-ref',
    });
    expect(state.access).toBe('new-acc');
    expect(state.refresh).toBe('new-ref');
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it('uses locked Android native refresh and handles SUCCESS, TRANSIENT_ERROR, and AUTH_REJECTED', async () => {
    mutablePlatform.OS = 'android';
    const { storage, mocks, state } = createMockTokenStorage({
      access: 'old-acc',
      refresh: 'old-ref',
    });
    const onSessionExpired = jest.fn(async () => {});
    const client = new HttpClient(storage);
    client.setSessionExpiredHandler(onSessionExpired);

    // 1. Native transient error keeps session alive
    (getAlertServiceTokens as jest.Mock).mockResolvedValueOnce({
      accessToken: 'old-acc',
      refreshToken: 'old-ref',
    });
    (refreshNativeAuthTokens as jest.Mock).mockResolvedValueOnce({
      status: 'TRANSIENT_ERROR',
      accessToken: null,
      refreshToken: null,
    });
    await expect(client.refreshAccessToken('old-acc')).resolves.toBeNull();
    expect(mocks.clearTokens).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();

    // 2. Native success updates JS SecureStore without double-hitting /refresh
    (getAlertServiceTokens as jest.Mock).mockResolvedValueOnce({
      accessToken: 'old-acc',
      refreshToken: 'old-ref',
    });
    (refreshNativeAuthTokens as jest.Mock).mockResolvedValueOnce({
      status: 'SUCCESS',
      accessToken: 'native-acc',
      refreshToken: 'native-ref',
    });
    await expect(client.refreshAccessToken('old-acc')).resolves.toBe('native-acc');
    expect(axios.post).not.toHaveBeenCalled();
    expect(state.access).toBe('native-acc');
    expect(state.refresh).toBe('native-ref');

    // 3. Native auth rejection clears tokens & background context
    (getAlertServiceTokens as jest.Mock).mockResolvedValueOnce({
      accessToken: 'native-acc',
      refreshToken: 'native-ref',
    });
    (refreshNativeAuthTokens as jest.Mock).mockResolvedValueOnce({
      status: 'AUTH_REJECTED',
      accessToken: null,
      refreshToken: null,
    });
    await expect(client.refreshAccessToken('native-acc')).resolves.toBeNull();
    expect(mocks.clearTokens).toHaveBeenCalledTimes(1);
    expect(clearNativeBackgroundContext).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });
});
