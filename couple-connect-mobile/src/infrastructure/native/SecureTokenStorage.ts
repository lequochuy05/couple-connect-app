import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'cc_access_token';
const REFRESH_TOKEN_KEY = 'cc_refresh_token';
const INSTALLATION_ID_KEY = 'cc_device_installation_id';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export class SecureTokenStorage {
  async saveTokens(tokens: StoredTokens): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken),
    ]);
  }

  async getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  }

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  }

  async clearTokens(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
  }

  async getOrCreateInstallationId(): Promise<string> {
    const existing = await SecureStore.getItemAsync(INSTALLATION_ID_KEY);
    if (existing) {
      return existing;
    }
    const generated = `and-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await SecureStore.setItemAsync(INSTALLATION_ID_KEY, generated);
    return generated;
  }
}
