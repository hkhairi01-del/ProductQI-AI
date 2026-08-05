import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  I18nManager,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { useSubscription } from '@/context/SubscriptionContext';
import { useLanguage } from '@/context/LanguageContext';
import type { LanguageCode } from '@/lib/i18n';
import { UsageMeter } from '@/components/UsageMeter';

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const { user, signOut, resendVerification, changePassword, deleteAccount } = useAuth();
  const { savedProducts, trackedCompetitorIds } = useApp();
  const { subscription, isPro } = useSubscription();
  const { language, supportedLanguages, setLanguage } = useLanguage();
  const [signingOut, setSigningOut] = useState(false);
  const [showLanguage, setShowLanguage] = useState(false);

  // Resend verification
  const [resending, setResending] = useState(false);
  const [resentDone, setResentDone] = useState(false);

  // Change password
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState(false);

  const handleSignOut = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(t('profile.sign_out_confirm_message'))) doSignOut();
      return;
    }
    Alert.alert(t('profile.sign_out_confirm_title'), t('profile.sign_out_confirm_message'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('profile.sign_out'), style: 'destructive', onPress: doSignOut },
    ]);
  };

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      router.back();
    } finally {
      setSigningOut(false);
    }
  };

  const handleResendVerification = async () => {
    setResending(true);
    try {
      await resendVerification();
      setResentDone(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('profile.resend_failed');
      Alert.alert(t('common.error'), msg);
    } finally {
      setResending(false);
    }
  };

  const handleChangePassword = async () => {
    setPwError(null);
    setPwSuccess(false);
    if (!currentPw || !newPw || !newPwConfirm) {
      setPwError(t('profile.errors.all_passwords_required'));
      return;
    }
    if (newPw.length < 8) {
      setPwError(t('profile.errors.password_too_short'));
      return;
    }
    if (newPw !== newPwConfirm) {
      setPwError(t('profile.errors.passwords_dont_match'));
      return;
    }
    setChangingPw(true);
    try {
      await changePassword(currentPw, newPw);
      setPwSuccess(true);
      setCurrentPw('');
      setNewPw('');
      setNewPwConfirm('');
      setShowChangePw(false);
      Alert.alert(t('common.ok'), t('profile.password_changed'));
    } catch (err: unknown) {
      setPwError(err instanceof Error ? err.message : t('errors.unknown'));
    } finally {
      setChangingPw(false);
    }
  };

  // Delete account
  const [showDelete, setShowDelete] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const doDeleteAccount = async () => {
    setDeleteError(null);
    if (user?.provider === 'local' && !deletePw) {
      setDeleteError(t('profile.errors.password_required_to_delete', 'Enter your password to confirm deletion.'));
      return;
    }
    setDeleting(true);
    try {
      await deleteAccount(user?.provider === 'local' ? deletePw : undefined);
      router.replace('/');
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : t('errors.unknown', 'Something went wrong'));
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeleteAccount = () => {
    const title = t('profile.delete_account_confirm_title', 'Delete account?');
    const msg = t(
      'profile.delete_account_confirm_message',
      'This permanently deletes your account and all data — saved products, conversations, and subscription info. This cannot be undone.',
    );
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(`${title}\n\n${msg}`)) doDeleteAccount();
      return;
    }
    Alert.alert(title, msg, [
      { text: t('common.cancel', 'Cancel'), style: 'cancel' },
      { text: t('profile.delete_account', 'Delete Account'), style: 'destructive', onPress: doDeleteAccount },
    ]);
  };

  const topInset = Platform.OS === 'web' ? 16 : insets.top;

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: topInset + 8, paddingBottom: insets.bottom + 40 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Feather name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'} size={18} color={colors.foreground} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>{t('profile.header_title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      {user ? (
        <>
          {/* Avatar + Name */}
          <View style={styles.avatarSection}>
            <View style={[styles.avatar, { backgroundColor: `${colors.primary}22`, borderColor: colors.primary }]}>
              <Text style={[styles.avatarInitial, { color: colors.primary }]}>
                {(user.name || user.email).charAt(0).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.displayName, { color: colors.foreground }]}>
              {user.name || t('profile.no_name_set')}
            </Text>
            <Text style={[styles.email, { color: colors.mutedForeground }]}>{user.email}</Text>

            {/* Email verification banner */}
            {!user.emailVerified && (
              <View
                style={[
                  styles.verifyBanner,
                  { backgroundColor: `${colors.warning}14`, borderColor: `${colors.warning}38` },
                ]}
              >
                <Feather name="alert-triangle" size={14} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.verifyTitle, { color: colors.warning }]}>{t('profile.email_not_verified_title')}</Text>
                  <Text style={[styles.verifyDesc, { color: colors.mutedForeground }]}>
                    {resentDone
                      ? t('profile.verification_sent_check_inbox')
                      : t('profile.check_inbox_or_resend')}
                  </Text>
                </View>
                {!resentDone && (
                  <TouchableOpacity
                    style={[styles.resendBtn, { borderColor: `${colors.warning}55` }]}
                    onPress={handleResendVerification}
                    disabled={resending}
                    activeOpacity={0.75}
                  >
                    {resending ? (
                      <ActivityIndicator size="small" color={colors.warning} />
                    ) : (
                      <Text style={[styles.resendText, { color: colors.warning }]}>{t('profile.resend_short')}</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* Stats */}
          <View style={[styles.statsRow, { borderColor: colors.border }]}>
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>{savedProducts.length}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{t('profile.saved_products')}</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>{trackedCompetitorIds.size}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{t('profile.tracked_stores')}</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statItem}>
              <Text style={[styles.statValue, { color: colors.foreground }]}>
                {user.provider === 'local' ? t('profile.sign_in_method_email') : user.provider.charAt(0).toUpperCase() + user.provider.slice(1)}
              </Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{t('profile.sign_in_method')}</Text>
            </View>
          </View>

          {/* Subscription section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{t('profile.subscription_section')}</Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.row, { borderBottomColor: colors.border }]}>
                <View style={[styles.rowIcon, { backgroundColor: isPro ? `${colors.warning}22` : colors.secondary }]}>
                  <Feather name={isPro ? 'zap' : 'user'} size={15} color={isPro ? colors.warning : colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{t('profile.current_plan')}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.rowValue, { color: colors.foreground }]}>
                      {isPro ? t('common.pro') : t('common.free')}
                    </Text>
                    {isPro && subscription?.currentPeriodEnd && (
                      <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>
                        · {t('profile.renews_on', { date: new Date(subscription.currentPeriodEnd).toLocaleDateString() })}
                      </Text>
                    )}
                  </View>
                </View>
                {!isPro && (
                  <TouchableOpacity
                    style={[styles.upgradePill, { backgroundColor: colors.primary }]}
                    onPress={() => router.push('/upgrade')}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.upgradePillText, { color: colors.primaryForeground }]}>{t('common.upgrade')}</Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={[styles.usageRow, { borderBottomColor: 'transparent' }]}>
                <UsageMeter compact={false} />
              </View>
            </View>
          </View>

          {/* Account section */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{t('profile.account_section')}</Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.row, { borderBottomColor: colors.border }]}>
                <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="user" size={15} color={colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{t('common.name')}</Text>
                  <Text style={[styles.rowValue, { color: colors.foreground }]}>
                    {user.name || t('profile.name_not_set')}
                  </Text>
                </View>
              </View>
              <View style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: user.provider === 'local' ? 1 : 0 }]}>
                <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="mail" size={15} color={colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{t('common.email')}</Text>
                  <Text style={[styles.rowValue, { color: colors.foreground }]}>{user.email}</Text>
                </View>
              </View>

              {/* Change password — only for local-auth accounts */}
              {user.provider === 'local' && (
                <>
                  <TouchableOpacity
                    style={[styles.row, { borderBottomColor: 'transparent' }]}
                    onPress={() => { setShowChangePw((v) => !v); setPwError(null); setPwSuccess(false); }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
                      <Feather name="lock" size={15} color={colors.mutedForeground} />
                    </View>
                    <View style={styles.rowContent}>
                      <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{t('common.password')}</Text>
                      <Text style={[styles.rowValue, { color: colors.foreground }]}>
                        {pwSuccess ? t('profile.password_updated') : t('profile.password_tap_to_change')}
                      </Text>
                    </View>
                    <Feather
                      name={showChangePw ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color={colors.mutedForeground}
                    />
                  </TouchableOpacity>

                  {showChangePw && (
                    <View style={[styles.changePwPanel, { borderTopColor: colors.border }]}>
                      {/* Current password */}
                      <View style={styles.field}>
                        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{t('profile.current_password_short')}</Text>
                        <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
                          <TextInput
                            style={[styles.input, { color: colors.foreground }]}
                            value={currentPw}
                            onChangeText={setCurrentPw}
                            placeholder="••••••••"
                            placeholderTextColor={colors.mutedForeground}
                            secureTextEntry={!showPw}
                            autoCapitalize="none"
                            autoCorrect={false}
                          />
                          <TouchableOpacity onPress={() => setShowPw((v) => !v)} activeOpacity={0.7}>
                            <Feather name={showPw ? 'eye-off' : 'eye'} size={15} color={colors.mutedForeground} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* New password */}
                      <View style={styles.field}>
                        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{t('profile.new_password_short')}</Text>
                        <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
                          <TextInput
                            style={[styles.input, { color: colors.foreground }]}
                            value={newPw}
                            onChangeText={setNewPw}
                            placeholder={t('profile.new_password_placeholder')}
                            placeholderTextColor={colors.mutedForeground}
                            secureTextEntry={!showPw}
                            autoCapitalize="none"
                            autoCorrect={false}
                          />
                        </View>
                      </View>

                      {/* Confirm new password */}
                      <View style={styles.field}>
                        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{t('profile.confirm_new_password_short')}</Text>
                        <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
                          <TextInput
                            style={[styles.input, { color: colors.foreground }]}
                            value={newPwConfirm}
                            onChangeText={setNewPwConfirm}
                            placeholder={t('profile.confirm_password_placeholder')}
                            placeholderTextColor={colors.mutedForeground}
                            secureTextEntry={!showPw}
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="done"
                            onSubmitEditing={handleChangePassword}
                          />
                        </View>
                      </View>

                      {/* Error */}
                      {pwError && (
                        <View style={[styles.errorBox, { backgroundColor: `${colors.destructive}14`, borderColor: `${colors.destructive}38` }]}>
                          <Feather name="alert-circle" size={13} color={colors.destructive} />
                          <Text style={[styles.errorText, { color: colors.destructive }]}>{pwError}</Text>
                        </View>
                      )}

                      {/* Submit */}
                      <TouchableOpacity
                        style={[styles.changePwBtn, { backgroundColor: colors.primary, opacity: changingPw ? 0.7 : 1 }]}
                        onPress={handleChangePassword}
                        disabled={changingPw}
                        activeOpacity={0.85}
                      >
                        {changingPw ? (
                          <ActivityIndicator size="small" color={colors.primaryForeground} />
                        ) : (
                          <Text style={[styles.changePwBtnText, { color: colors.primaryForeground }]}>
                            {t('profile.update_password')}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}
            </View>
          </View>

          {/* Preferences — language */}
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{t('profile.language').toUpperCase()}</Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.row, { borderBottomColor: 'transparent' }]}
                onPress={() => setShowLanguage((v) => !v)}
                activeOpacity={0.8}
              >
                <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
                  <Feather name="globe" size={15} color={colors.mutedForeground} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{t('profile.language')}</Text>
                  <Text style={[styles.rowValue, { color: colors.foreground }]}>
                    {supportedLanguages.find((l) => l.code === language)?.nativeLabel ?? language}
                  </Text>
                </View>
                <Feather name={showLanguage ? 'chevron-up' : 'chevron-down'} size={16} color={colors.mutedForeground} />
              </TouchableOpacity>

              {showLanguage && (
                <View style={[styles.changePwPanel, { borderTopColor: colors.border, gap: 0 }]}>
                  {supportedLanguages.map((opt) => {
                    const active = opt.code === language;
                    return (
                      <TouchableOpacity
                        key={opt.code}
                        style={styles.langOption}
                        onPress={() => {
                          setShowLanguage(false);
                          void setLanguage(opt.code as LanguageCode);
                        }}
                        activeOpacity={0.7}
                      >
                        <View style={styles.rowContent}>
                          <Text style={[styles.rowValue, { color: active ? colors.primary : colors.foreground }]}>
                            {opt.nativeLabel}
                          </Text>
                          <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>{opt.label}</Text>
                        </View>
                        {active && <Feather name="check" size={16} color={colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </View>

          {/* Sign Out */}
          <TouchableOpacity
            style={[styles.signOutBtn, { backgroundColor: `${colors.destructive}18`, borderColor: `${colors.destructive}44` }]}
            onPress={handleSignOut}
            disabled={signingOut}
            activeOpacity={0.85}
          >
            {signingOut ? (
              <ActivityIndicator size="small" color={colors.destructive} />
            ) : (
              <>
                <Feather name="log-out" size={16} color={colors.destructive} />
                <Text style={[styles.signOutText, { color: colors.destructive }]}>{t('profile.sign_out')}</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Danger zone — delete account (App Store compliance) */}
          <View style={[styles.section, { marginTop: 24 }]}>
            <Text style={[styles.sectionTitle, { color: colors.destructive }]}>
              {t('profile.danger_zone', 'DANGER ZONE')}
            </Text>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: `${colors.destructive}44` }]}>
              <TouchableOpacity
                style={[styles.row, { borderBottomColor: 'transparent' }]}
                onPress={() => { setShowDelete((v) => !v); setDeleteError(null); }}
                activeOpacity={0.8}
              >
                <View style={[styles.rowIcon, { backgroundColor: `${colors.destructive}18` }]}>
                  <Feather name="trash-2" size={15} color={colors.destructive} />
                </View>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, { color: colors.mutedForeground }]}>
                    {t('profile.delete_account', 'Delete Account')}
                  </Text>
                  <Text style={[styles.rowValue, { color: colors.destructive }]}>
                    {t('profile.delete_account_desc', 'Permanently erase your account and data')}
                  </Text>
                </View>
                <Feather name={showDelete ? 'chevron-up' : 'chevron-down'} size={16} color={colors.mutedForeground} />
              </TouchableOpacity>

              {showDelete && (
                <View style={[styles.changePwPanel, { borderTopColor: colors.border }]}>
                  {user.provider === 'local' && (
                    <View style={styles.field}>
                      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                        {t('profile.confirm_with_password', 'Confirm with your password')}
                      </Text>
                      <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
                        <TextInput
                          style={[styles.input, { color: colors.foreground }]}
                          value={deletePw}
                          onChangeText={setDeletePw}
                          placeholder="••••••••"
                          placeholderTextColor={colors.mutedForeground}
                          secureTextEntry
                          autoCapitalize="none"
                          autoCorrect={false}
                        />
                      </View>
                    </View>
                  )}

                  {deleteError && (
                    <View style={[styles.errorBox, { backgroundColor: `${colors.destructive}14`, borderColor: `${colors.destructive}38` }]}>
                      <Feather name="alert-circle" size={13} color={colors.destructive} />
                      <Text style={[styles.errorText, { color: colors.destructive }]}>{deleteError}</Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.changePwBtn, { backgroundColor: colors.destructive, opacity: deleting ? 0.7 : 1 }]}
                    onPress={confirmDeleteAccount}
                    disabled={deleting}
                    activeOpacity={0.85}
                  >
                    {deleting ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={[styles.changePwBtnText, { color: '#fff' }]}>
                        {t('profile.delete_account', 'Delete Account')}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </>
      ) : (
        /* Not signed in state */
        <View style={styles.notSignedIn}>
          <View style={[styles.notSignedIcon, { backgroundColor: `${colors.primary}18` }]}>
            <Feather name="user" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.notSignedTitle, { color: colors.foreground }]}>{t('profile.no_account_title')}</Text>
          <Text style={[styles.notSignedDesc, { color: colors.mutedForeground }]}>
            {t('profile.no_account_desc')}
          </Text>
          <TouchableOpacity
            style={[styles.signInBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
          >
            <Text style={[styles.signInBtnText, { color: colors.primaryForeground }]}>{t('common.sign_in')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.registerBtn, { borderColor: colors.border, backgroundColor: colors.secondary }]}
            onPress={() => router.push('/(auth)/register')}
            activeOpacity={0.85}
          >
            <Text style={[styles.registerBtnText, { color: colors.foreground }]}>{t('common.create_account')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  avatarSection: { alignItems: 'center', gap: 8, marginBottom: 24 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  avatarInitial: { fontSize: 32, fontFamily: 'Inter_700Bold' },
  displayName: { fontSize: 20, fontFamily: 'Inter_700Bold' },
  email: { fontSize: 14, fontFamily: 'Inter_400Regular' },
  verifyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginTop: 6,
  },
  verifyTitle: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  verifyDesc: { fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 1 },
  resendBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 64,
    alignItems: 'center',
  },
  resendText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  statsRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 24,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  statLabel: { fontSize: 11, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  statDivider: { width: 1, marginVertical: 4 },
  section: { gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 11, fontFamily: 'Inter_700Bold', letterSpacing: 0.8 },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowContent: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  rowValue: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  changePwPanel: {
    borderTopWidth: 1,
    padding: 14,
    gap: 12,
  },
  field: { gap: 6 },
  langOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  fieldLabel: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
  },
  input: { flex: 1, fontSize: 14, fontFamily: 'Inter_400Regular' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
  },
  errorText: { flex: 1, fontSize: 12, fontFamily: 'Inter_500Medium' },
  changePwBtn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  changePwBtnText: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 16,
  },
  signOutText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  upgradePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  upgradePillText: { fontSize: 12, fontFamily: 'Inter_700Bold' },
  usageRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  notSignedIn: { flex: 1, alignItems: 'center', paddingTop: 60, gap: 12 },
  notSignedIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  notSignedTitle: { fontSize: 22, fontFamily: 'Inter_700Bold' },
  notSignedDesc: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 24,
    marginBottom: 8,
  },
  signInBtn: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold' },
  registerBtn: {
    width: '100%',
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  registerBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
