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
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';

export default function ResetPasswordScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { resetPassword } = useAuth();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!token) {
      setError(t('auth.reset_password.errors.no_token'));
      return;
    }
    if (!password || !confirm) {
      setError(t('auth.reset_password.errors.fill_both_fields'));
      return;
    }
    if (password.length < 8) {
      setError(t('auth.reset_password.errors.password_too_short'));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.reset_password.errors.passwords_dont_match'));
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('auth.reset_password.errors.reset_failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
        ]}
      >
        {done ? (
          <View style={styles.successCard}>
            <View style={[styles.iconWrap, { backgroundColor: `${colors.success}18` }]}>
              <Feather name="check-circle" size={40} color={colors.success} />
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>
              {t('auth.reset_password.success_title')}
            </Text>
            <Text style={[styles.desc, { color: colors.mutedForeground }]}>
              {t('auth.reset_password.success_message')}
            </Text>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.primary }]}
              onPress={() => router.replace('/(auth)/login')}
              activeOpacity={0.85}
            >
              <Text style={[styles.btnText, { color: colors.primaryForeground }]}>
                {t('common.sign_in')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.formCard}>
            {/* Header */}
            <View style={styles.headerArea}>
              <View style={[styles.iconWrap, { backgroundColor: `${colors.primary}18` }]}>
                <Feather name="lock" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.title, { color: colors.foreground }]}>
                {t('auth.reset_password.title')}
              </Text>
              <Text style={[styles.desc, { color: colors.mutedForeground }]}>
                {t('auth.reset_password.description')}
              </Text>
            </View>

            {/* Password field */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.foreground }]}>
                {t('auth.reset_password.new_password')}
              </Text>
              <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
                <Feather name="lock" size={16} color={colors.mutedForeground} />
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={t('auth.reset_password.new_password_placeholder')}
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="newPassword"
                  returnKeyType="next"
                />
                <TouchableOpacity onPress={() => setShowPw((v) => !v)} activeOpacity={0.7}>
                  <Feather name={showPw ? 'eye-off' : 'eye'} size={16} color={colors.mutedForeground} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirm field */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.foreground }]}>
                {t('auth.reset_password.confirm_password')}
              </Text>
              <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
                <Feather name="lock" size={16} color={colors.mutedForeground} />
                <TextInput
                  style={[styles.input, { color: colors.foreground }]}
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder={t('auth.reset_password.confirm_password_placeholder')}
                  placeholderTextColor={colors.mutedForeground}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit}
                />
              </View>
            </View>

            {/* Error */}
            {error && (
              <View
                style={[
                  styles.errorBox,
                  { backgroundColor: `${colors.destructive}18`, borderColor: `${colors.destructive}44` },
                ]}
              >
                <Feather name="alert-circle" size={14} color={colors.destructive} />
                <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
              </View>
            )}

            {/* Submit */}
            <TouchableOpacity
              style={[
                styles.btn,
                { backgroundColor: loading ? colors.secondary : colors.primary, marginTop: 4 },
              ]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.mutedForeground} />
              ) : (
                <Text style={[styles.btnText, { color: colors.primaryForeground }]}>
                  {t('auth.reset_password.submit_btn')}
                </Text>
              )}
            </TouchableOpacity>

            {/* Back link */}
            <TouchableOpacity
              style={styles.backLink}
              onPress={() => router.replace('/(auth)/login')}
              activeOpacity={0.7}
            >
              <Feather name="arrow-left" size={14} color={colors.mutedForeground} />
              <Text style={[styles.backText, { color: colors.mutedForeground }]}>
                {t('auth.reset_password.back_btn')}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  successCard: { alignItems: 'center', gap: 16 },
  formCard: { gap: 16 },
  headerArea: { alignItems: 'center', gap: 12, marginBottom: 8 },
  iconWrap: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 24, fontFamily: 'Inter_700Bold', textAlign: 'center' },
  desc: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 8,
  },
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  errorText: { flex: 1, fontSize: 13, fontFamily: 'Inter_500Medium' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    height: 52,
    borderRadius: 14,
  },
  btnText: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  backText: { fontSize: 13, fontFamily: 'Inter_500Medium' },
});
