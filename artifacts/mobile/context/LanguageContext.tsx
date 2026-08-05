/**
 * LanguageContext — runtime language switching with RTL support.
 *
 * Wraps i18n.changeLanguage() and I18nManager.forceRTL().
 * RTL changes require an app restart to take effect; this context shows a
 * restart prompt when switching to/from Arabic.
 *
 * Usage:
 *   const { language, setLanguage, isRTL } = useLanguage();
 */

import React, { createContext, useCallback, useContext, useState } from 'react';
import { Alert, I18nManager, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import i18n, {
  type LanguageCode,
  SUPPORTED_LANGUAGES,
  type LanguageOption,
  isRTLLanguage,
  storeLanguage,
} from '@/lib/i18n';

interface LanguageContextValue {
  language: LanguageCode;
  isRTL: boolean;
  supportedLanguages: LanguageOption[];
  setLanguage: (code: LanguageCode) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

interface LanguageProviderProps {
  children: React.ReactNode;
  initialLanguage: LanguageCode;
}

export function LanguageProvider({ children, initialLanguage }: LanguageProviderProps) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);

  const setLanguage = useCallback(async (code: LanguageCode) => {
    if (code === language) return;

    const willChangeRTL = isRTLLanguage(code) !== isRTLLanguage(language);

    await storeLanguage(code);
    await i18n.changeLanguage(code);
    setLanguageState(code);

    if (willChangeRTL) {
      I18nManager.forceRTL(isRTLLanguage(code));

      // RTL layout changes require a reload
      if (Platform.OS !== 'web') {
        Alert.alert(
          i18n.t('profile.language_restart_title'),
          i18n.t('profile.language_restart_message'),
          [
            {
              text: i18n.t('profile.language_restart_btn'),
              onPress: () => {
                // Expo updates reload (works in both Expo Go and builds)
                try {
                  void Updates.reloadAsync();
                } catch {
                  // Fallback: RN's DevSettings reload (dev only)
                  // In production without expo-updates the user needs to kill & reopen
                }
              },
            },
          ],
          { cancelable: false },
        );
      }
    }
  }, [language]);

  const isRTL = isRTLLanguage(language);

  return (
    <LanguageContext.Provider
      value={{
        language,
        isRTL,
        supportedLanguages: SUPPORTED_LANGUAGES,
        setLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
