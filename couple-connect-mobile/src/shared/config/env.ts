const DEFAULT_API_BASE_URL = 'http://10.0.2.2:8080';
const DEFAULT_WS_BASE_URL = 'ws://10.0.2.2:8080/ws';

export interface AppEnvironment {
  apiBaseUrl: string;
  wsBaseUrl: string;
}

export function getAppEnvironment(): AppEnvironment {
  const apiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL ?? DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const wsBaseUrl = (process.env.EXPO_PUBLIC_WS_BASE_URL ?? DEFAULT_WS_BASE_URL).replace(/\/+$/, '');
  return {
    apiBaseUrl,
    wsBaseUrl,
  };
}
