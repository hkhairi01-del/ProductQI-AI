/**
 * i18n — Internationalization setup for ProductIntel AI
 *
 * Supports: English (en), French (fr), Spanish (es), Arabic (ar / RTL)
 *
 * - Device locale is detected automatically via expo-localization
 * - User-selected language is persisted in AsyncStorage
 * - Arabic triggers RTL layout via I18nManager
 * - Call initI18n() before rendering the root layout
 */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nManager, Platform } from 'react-native';

import en from '../locales/en.json';
import fr from '../locales/fr.json';
import es from '../locales/es.json';
import ar from '../locales/ar.json';

export const LANGUAGE_STORAGE_KEY = 'productintel:language';

export type LanguageCode = 'en' | 'fr' | 'es' | 'ar';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  rtl: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', rtl: false },
  { code: 'fr', label: 'French', nativeLabel: 'Français', rtl: false },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', rtl: false },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true },
];

export function isRTLLanguage(code: LanguageCode): boolean {
  return code === 'ar';
}

/**
 * Apply layout direction for a language.
 *
 * On native, I18nManager.forceRTL() only takes effect after an app reload, so
 * callers are responsible for prompting a restart when the direction changes.
 * On web we can flip the document direction immediately for the current session.
 */
export function applyLayoutDirection(code: LanguageCode): void {
  const shouldBeRTL = isRTLLanguage(code);

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dir = shouldBeRTL ? 'rtl' : 'ltr';
      document.documentElement.lang = code;
    }
    return;
  }

  // Native: allow RTL globally, then force the desired direction.
  I18nManager.allowRTL(shouldBeRTL);
  if (I18nManager.isRTL !== shouldBeRTL) {
    I18nManager.forceRTL(shouldBeRTL);
  }
}

export async function getStoredLanguage(): Promise<LanguageCode | null> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    const valid: LanguageCode[] = ['en', 'fr', 'es', 'ar'];
    if (stored && valid.includes(stored as LanguageCode)) {
      return stored as LanguageCode;
    }
  } catch {}
  return null;
}

export async function storeLanguage(code: LanguageCode): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {}
}

/** Map device locale tag to a supported language code, falling back to 'en'. */
function detectDeviceLanguage(): LanguageCode {
  try {
    const locales = Localization.getLocales();
    const tag = locales[0]?.languageTag ?? 'en';
    const base = tag.split('-')[0].toLowerCase() as LanguageCode;
    const supported: LanguageCode[] = ['en', 'fr', 'es', 'ar'];
    return supported.includes(base) ? base : 'en';
  } catch {
    return 'en';
  }
}

/**
 * Initialize i18n synchronously with a known language code.
 * Call this after you've resolved the stored/device language.
 */
export function setupI18n(language: LanguageCode = 'en'): void {
  if (i18n.isInitialized) {
    if (i18n.language !== language) {
      void i18n.changeLanguage(language);
    }
    return;
  }

  i18n.use(initReactI18next).init({
    compatibilityJSON: 'v4',
    resources: {
      en: { translation: en },
      fr: { translation: fr },
      es: { translation: es },
      ar: { translation: ar },
    },
    lng: language,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    // Disable react suspense — we manage loading state ourselves
    react: { useSuspense: false },
  });

  // Sync layout direction (native forceRTL / web document dir)
  applyLayoutDirection(language);
}

/**
 * Load stored language preference (async), then initialize i18n.
 * Returns the active language code.
 */
export async function initI18n(): Promise<LanguageCode> {
  const stored = await getStoredLanguage();
  const language = stored ?? detectDeviceLanguage();
  setupI18n(language);
  return language;
}

export default i18n;
