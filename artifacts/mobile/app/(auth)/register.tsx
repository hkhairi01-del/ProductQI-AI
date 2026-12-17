import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useFirebaseAuth } from '@/context/FirebaseAuthContext';

export default function RegisterScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { signUp } = useAuth();
  const { signInWithGoogle, signInWithApple, isGoogleConfigured, isConfigured } =
    useFirebaseAuth();
  // Apple sign-in is iOS-only and needs Firebase configured; never on web
  // (no web OAuth path yet — email/password is the web sign-in method).
  const showApple = Platform.OS === 'ios' && isConfigured;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const navigateAfterAuth = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleRegister = async () => {
    if (!email.trim() || !password) {
      setError(t('auth.register.errors.email_password_required'));
      return;
    }
    if (password.length < 8) {
      setError(t('auth.register.errors.password_too_short'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim() || undefined);
      navigateAfterAuth();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('auth.register.errors.registration_failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSocialLoading('google');
    try {
      await signInWithGoogle();
      navigateAfterAuth();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('auth.register.errors.google_failed');
      if (!message.toLowerCase().includes('cancel')) {
        setError(message);
      }
    } finally {
      setSocialLoading(null);
    }
  };

  const handleAppleSignIn = async () => {
    setError(null);
    setSocialLoading('apple');
    try {
      await signInWithApple();
      navigateAfterAuth();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('auth.register.errors.apple_failed');
      if (!message.toLowerCase().includes('cancel') && !message.includes('ERR_CANCELED')) {
        setError(message);
      }
    } finally {
      setSocialLoading(null);
    }
  };

  const isBusy = loading || socialLoading !== null;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Close button — only shown when opened on top of the app (not as entry-point) */}
        {router.canGoBack() && (
          <TouchableOpacity
            style={[styles.closeBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
            onPress={() => router.back()}
            activeOpacity={0.8}
          >
            <Feather name="x" size={18} color={colors.foreground} />
          </TouchableOpacity>
        )}

        {/* Logo */}
        <View style={styles.logoArea}>
          <View style={[styles.logoIcon, { backgroundColor: `${colors.primary}22` }]}>
            <Feather name="cpu" size={28} color={colors.primary} />
          </View>
          <Text style={[styles.appName, { color: colors.foreground }]}>{t('auth.register.title')}</Text>
          <Text style={[styles.tagline, { color: colors.mutedForeground }]}>
            {t('auth.register.tagline')}
          </Text>
        </View>

        {/* Form */}
        <View style={styles.form}>
          {/* Name (optional) */}
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.foreground }]}>
              {t('auth.register.name_label')} <Text style={{ color: colors.mutedForeground }}>{t('common.optional')}</Text>
            </Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
              <Feather name="user" size={16} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={name}
                onChangeText={setName}
                placeholder={t('auth.register.name_placeholder')}
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="words"
                textContentType="name"
                autoComplete="name"
              />
            </View>
          </View>

          {/* Email */}
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.foreground }]}>{t('common.email')}</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
              <Feather name="mail" size={16} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={email}
                onChangeText={setEmail}
                placeholder={t('auth.register.email_placeholder')}
                placeholderTextColor={colors.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
              />
            </View>
          </View>

          {/* Password */}
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.foreground }]}>{t('common.password')}</Text>
            <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
              <Feather name="lock" size={16} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                value={password}
                onChangeText={setPassword}
                placeholder={t('auth.register.password_placeholder')}
                placeholderTextColor={colors.mutedForeground}
                secureTextEntry={!showPassword}
                textContentType="newPassword"
                autoComplete="new-password"
                returnKeyType="done"
                onSubmitEditing={handleRegister}
              />
              <TouchableOpacity onPress={() => setShowPassword((s) => !s)} activeOpacity={0.7}>
                <Feather
                  name={showPassword ? 'eye-off' : 'eye'}
                  size={16}
                  color={colors.mutedForeground}
                />
              </TouchableOpacity>
            </View>
            {password.length > 0 && password.length < 8 && (
              <Text style={[styles.hint, { color: colors.warning }]}>
                {t('auth.register.password_hint', { count: 8 - password.length })}
              </Text>
            )}
          </View>

          {/* Error */}
          {error && (
            <View style={[styles.errorBox, { backgroundColor: `${colors.destructive}18`, borderColor: `${colors.destructive}44` }]}>
              <Feather name="alert-circle" size={14} color={colors.destructive} />
              <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
            </View>
          )}

          {/* Register button */}
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { backgroundColor: isBusy ? colors.secondary : colors.primary },
            ]}
            onPress={handleRegister}
            disabled={isBusy}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.mutedForeground} />
            ) : (
              <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                {t('auth.register.create_btn')}
              </Text>
            )}
          </TouchableOpacity>

          {/* Social sign-in — only rendered when configured */}
          {(isGoogleConfigured || showApple) && (
            <>
              <View style={styles.divider}>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                <Text style={[styles.dividerText, { color: colors.mutedForeground }]}>{t('common.or_continue_with')}</Text>
                <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              </View>

              {/* Google Sign-In — only shown when EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is set */}
              {isGoogleConfigured && (
                <TouchableOpacity
                  style={[styles.socialBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
                  onPress={handleGoogleSignIn}
                  disabled={isBusy}
                  activeOpacity={0.85}
                >
                  {socialLoading === 'google' ? (
                    <ActivityIndicator size="small" color={colors.mutedForeground} />
                  ) : (
                    <>
                      <Feather name="chrome" size={18} color={colors.foreground} />
                      <Text style={[styles.socialBtnText, { color: colors.foreground }]}>
                        {t('common.continue_with_google')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              {/* Apple Sign-In — iOS only, skipped per current plan */}
              {showApple && (
                <TouchableOpacity
                  style={[styles.socialBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
                  onPress={handleAppleSignIn}
                  disabled={isBusy}
                  activeOpacity={0.85}
                >
                  {socialLoading === 'apple' ? (
                    <ActivityIndicator size="small" color={colors.mutedForeground} />
                  ) : (
                    <>
                      <Feather name="command" size={18} color={colors.foreground} />
                      <Text style={[styles.socialBtnText, { color: colors.foreground }]}>
                        {t('common.continue_with_apple')}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </>
          )}

          {/* Divider — sign in */}
          <View style={styles.divider}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.mutedForeground }]}>{t('auth.register.have_account')}</Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          {/* Sign in link */}
          <TouchableOpacity
            style={[styles.secondaryBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
            onPress={() => router.replace('/(auth)/login')}
            activeOpacity={0.85}
          >
            <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>{t('common.sign_in')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 24 },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
  },
  logoArea: { alignItems: 'center', gap: 12, marginBottom: 40 },
  logoIcon: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appName: { fontSize: 26, fontFamily: 'Inter_700Bold' },
  tagline: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 21,
    paddingHorizontal: 16,
  },
  form: { gap: 16 },
  field: { gap: 8 },
  label: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 50,
  },
  input: { flex: 1, fontSize: 15, fontFamily: 'Inter_400Regular' },
  hint: { fontSize: 12, fontFamily: 'Inter_400Regular' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  errorText: { flex: 1, fontSize: 13, fontFamily: 'Inter_500Medium' },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 4,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  socialBtn: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  socialBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  secondaryBtn: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
