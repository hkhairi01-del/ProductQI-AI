/**
 * Native keyboard provider (react-native-keyboard-controller).
 * Metro resolves KeyboardProvider.web.tsx instead for web bundles, so the
 * native module never enters the web build. Keep the props identical.
 */
import React from 'react';
import { KeyboardProvider as NativeKeyboardProvider } from 'react-native-keyboard-controller';

export function KeyboardProvider({ children }: { children: React.ReactNode }) {
  return <NativeKeyboardProvider>{children}</NativeKeyboardProvider>;
}
