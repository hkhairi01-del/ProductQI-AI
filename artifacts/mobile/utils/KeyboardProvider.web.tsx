/**
 * Web keyboard provider: browsers handle the on-screen keyboard themselves,
 * so this is a pass-through. Exists so react-native-keyboard-controller
 * (native-only) is excluded from the web bundle.
 */
import React from 'react';

export function KeyboardProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
