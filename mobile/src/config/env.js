import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra || {};

// Values come from app.json's `expo.extra` (baked into the APK at build time).
// For local development you can override with EXPO_PUBLIC_* env vars before
// `expo start`.
//   apiUrl       - the deployed backend, e.g. https://pulse-api.vercel.app/api
//   supabaseUrl  - https://<ref>.supabase.co
//   supabaseKey  - the PUBLISHABLE key (sb_publishable_...). Never the secret key.
export const API_URL = process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || 'http://localhost:3000/api';
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || extra.supabaseUrl || '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY || extra.supabaseKey || '';
