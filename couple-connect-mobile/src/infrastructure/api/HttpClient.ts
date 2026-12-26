import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import {
  clearNativeBackgroundContext,
  getAlertServiceTokens,
  refreshNativeAuthTokens,
  syncNativeAuthTokens,
} from '@modules/screen-time';
import { getAppEnvironment } from '@/shared/config/env';
import { AppError, AppErrorCode } from '@/shared/errors/AppError';
import { SecureTokenStorage } from '@/infrastructure/native/SecureTokenStorage';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
}

interface ProblemDetailPayload {
  detail?: string;
  title?: string;
  errorCode?: string;
  fieldErrors?: Record<string, string>;
}

function extractBearerToken(headerValue: unknown): string | null {
  if (typeof headerValue !== 'string') {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match?.[1]?.trim() || null;
}

export class HttpClient {
  readonly axiosInstance: AxiosInstance;
  private readonly tokenStorage: SecureTokenStorage;
  private refreshPromise: Promise<string | null> | null = null;
  private onSessionExpired?: () => Promise<void>;

  constructor(tokenStorage: SecureTokenStorage) {
    this.tokenStorage = tokenStorage;
    const env = getAppEnvironment();

    this.axiosInstance = axios.create({
      baseURL: env.apiBaseUrl,
      timeout: 15_000,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
    });

    this.setupInterceptors();
  }

  setSessionExpiredHandler(handler: () => Promise<void>): void {
    this.onSessionExpired = handler;
  }

  refreshAccessToken(failedAccessToken?: string | null): Promise<string | null> {
    return this.refreshAccessTokenSingleFlight(failedAccessToken ?? null);
  }

  private setupInterceptors(): void {
    this.axiosInstance.interceptors.request.use(async (config) => {
      const token = await this.tokenStorage.getAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      config.headers['X-Request-Id'] = `mob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      return config;
    });

    this.axiosInstance.interceptors.response.use(
      (response) => response,
      async (error: AxiosError<ProblemDetailPayload>) => {
        const originalConfig = error.config as RetryableRequestConfig | undefined;
        const status = error.response?.status;

        if (
          status === 401 &&
          originalConfig &&
          !originalConfig._retry &&
          !originalConfig.url?.includes('/api/v1/auth/')
        ) {
          originalConfig._retry = true;
          const failedAccessToken = extractBearerToken(originalConfig.headers?.Authorization);
          const nextAccessToken = await this.refreshAccessTokenSingleFlight(failedAccessToken);
          if (nextAccessToken) {
            originalConfig.headers.Authorization = `Bearer ${nextAccessToken}`;
            return this.axiosInstance(originalConfig);
          }
        }

        throw this.mapAxiosError(error);
      },
    );
  }

  private async expireSession(): Promise<void> {
    await this.tokenStorage.clearTokens();
    if (Platform?.OS === 'android') {
      await clearNativeBackgroundContext().catch(() => {});
    }
    if (this.onSessionExpired) {
      await this.onSessionExpired();
    }
  }

  private async refreshAccessTokenSingleFlight(failedAccessToken: string | null): Promise<string | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const [storedAccessToken, storedRefreshToken] = await Promise.all([
          this.tokenStorage.getAccessToken(),
          this.tokenStorage.getRefreshToken(),
        ]);
        const env = getAppEnvironment();

        // Check if native background sync/service already rotated tokens ahead of JS SecureStore
        if (Platform?.OS === 'android') {
          const nativeTokens = await getAlertServiceTokens().catch(() => null);
          const nativeAccess = nativeTokens?.accessToken?.trim() || null;
          const nativeRefresh = nativeTokens?.refreshToken?.trim() || null;

          if (
            nativeAccess &&
            nativeRefresh &&
            (nativeRefresh !== storedRefreshToken ||
              (failedAccessToken !== null && nativeAccess !== failedAccessToken))
          ) {
            await this.tokenStorage.saveTokens({
              accessToken: nativeAccess,
              refreshToken: nativeRefresh,
            });
            return nativeAccess;
          }

          // Use single locked native refresh to prevent JS/Kotlin refresh-token reuse races
          const nativeOutcome = await refreshNativeAuthTokens(
            failedAccessToken ?? storedAccessToken,
            storedRefreshToken,
            env.apiBaseUrl,
          ).catch(() => null);

          if (nativeOutcome) {
            if (
              nativeOutcome.status === 'SUCCESS' &&
              nativeOutcome.accessToken &&
              nativeOutcome.refreshToken
            ) {
              await this.tokenStorage.saveTokens({
                accessToken: nativeOutcome.accessToken,
                refreshToken: nativeOutcome.refreshToken,
              });
              return nativeOutcome.accessToken;
            }
            if (nativeOutcome.status === 'AUTH_REJECTED') {
              await this.expireSession();
              return null;
            }
            // TRANSIENT_ERROR: keep tokens intact and let future requests retry
            return null;
          }
        }

        if (!storedRefreshToken) {
          return null;
        }

        const { data } = await axios.post<RefreshResponse>(
          `${env.apiBaseUrl}/api/v1/auth/refresh`,
          { refreshToken: storedRefreshToken },
          { timeout: 10_000 },
        );
        await this.tokenStorage.saveTokens({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        });
        if (Platform?.OS === 'android') {
          syncNativeAuthTokens(
            env.apiBaseUrl,
            env.wsBaseUrl,
            data.accessToken,
            data.refreshToken,
          ).catch(() => {});
        }
        return data.accessToken;
      } catch (err) {
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        // ONLY clear session when the server explicitly rejects the refresh token (401/403).
        // Never log users out due to transient network errors, timeouts, or 5xx responses.
        if (status === 401 || status === 403) {
          await this.expireSession();
        }
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private mapAxiosError(error: AxiosError<ProblemDetailPayload>): AppError {
    if (!error.response) {
      return new AppError(
        'NETWORK_ERROR',
        'Không thể kết nối máy chủ. Dữ liệu sẽ tiếp tục được lưu cục bộ.',
        { cause: error },
      );
    }

    const status = error.response.status;
    const body = error.response.data;
    const code = this.mapErrorCode(status, body?.errorCode);
    const message = body?.detail || body?.title || error.message || 'Yêu cầu thất bại.';

    return new AppError(code, message, {
      statusCode: status,
      fieldErrors: body?.fieldErrors,
      cause: error,
    });
  }

  private mapErrorCode(status: number, serverCode?: string): AppErrorCode {
    if (serverCode === 'SHARING_DISABLED') return 'SHARING_DISABLED';
    if (serverCode === 'PERMISSION_REVOKED') return 'PERMISSION_REVOKED';
    if (serverCode === 'COUPLE_INACTIVE') return 'COUPLE_INACTIVE';
    if (status === 400) return 'VALIDATION_ERROR';
    if (status === 401) return 'UNAUTHORIZED';
    if (status === 403) return 'FORBIDDEN';
    if (status === 404) return 'NOT_FOUND';
    if (status === 409) return 'CONFLICT';
    return 'UNKNOWN_ERROR';
  }
}
