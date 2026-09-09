import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra || {};

// Falls back to app.json's `expo.extra` values. Override per-environment by
// setting EXPO_PUBLIC_API_URL / EXPO_PUBLIC_SOCKET_URL before `expo start`,
// or by editing app.json directly for a persistent change.
// NOTE: 'localhost' only reaches the host machine from an iOS simulator or
// web build. For a physical device or Android emulator, point these at your
// machine's LAN IP (Android emulator: 10.0.2.2) instead.
export const API_URL = process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || 'http://localhost:3000/api';
export const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || extra.socketUrl || 'http://localhost:3000';
