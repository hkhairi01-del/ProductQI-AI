import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useAuth } from './AuthContext';

const getBase = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/subscription`;

export interface SubscriptionData {
  plan: 'free' | 'pro';
  status: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  trialEndsAt: string | null;
}

export interface UsageData {
  today: number;
  limit: number | null; // null = unlimited (Pro)
  resetAt: string;
}

export interface PlanFeatures {
  dailyPicks: boolean;
  adsIntelligence: boolean;
  competitorAnalysis: boolean;
  unlimitedAnalyses: boolean;
  exportReports: boolean;
}

interface SubscriptionContextValue {
  subscription: SubscriptionData | null;
  usage: UsageData;
  features: PlanFeatures;
  isPro: boolean;
  isAtLimit: boolean;
  isLoading: boolean;
  refresh: () => Promise<void>;
  cancelSubscription: () => Promise<void>;
}

const DEFAULT_USAGE: UsageData = { today: 0, limit: 10, resetAt: '' };
const FREE_FEATURES: PlanFeatures = {
  dailyPicks: false,
  adsIntelligence: false,
  competitorAnalysis: false,
  unlimitedAnalyses: false,
  exportReports: false,
};

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [usage, setUsage] = useState<UsageData>(DEFAULT_USAGE);
  const [features, setFeatures] = useState<PlanFeatures>(FREE_FEATURES);
  const [isLoading, setIsLoading] = useState(false);

  const fetchSubscription = useCallback(async (t: string | null) => {
    if (!t) {
      setSubscription(null);
      setUsage(DEFAULT_USAGE);
      setFeatures(FREE_FEATURES);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`${getBase()}/me`, {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (res.ok) {
        const data = await res.json() as {
          subscription: SubscriptionData;
          usage: UsageData;
          features: PlanFeatures;
        };
        setSubscription(data.subscription);
        setUsage(data.usage);
        setFeatures(data.features);
      }
    } catch {
      // Network error — keep cached state
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Re-fetch whenever the auth token changes (sign-in/sign-out)
  useEffect(() => {
    fetchSubscription(token);
  }, [token, fetchSubscription]);

  // Also refresh when the user ID changes (switch accounts)
  const userId = user?.id;
  useEffect(() => {
    if (userId && token) fetchSubscription(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const refresh = useCallback(async () => {
    await fetchSubscription(token);
  }, [token, fetchSubscription]);

  const cancelSubscription = useCallback(async () => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch(`${getBase()}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { error?: string };
      throw new Error(body.error ?? 'Cancel failed');
    }
    await fetchSubscription(token);
  }, [token, fetchSubscription]);

  const isPro = subscription?.plan === 'pro' && subscription?.status !== 'canceled';
  const isAtLimit = !isPro && usage.limit !== null && usage.today >= usage.limit;

  return (
    <SubscriptionContext.Provider
      value={{
        subscription,
        usage,
        features,
        isPro,
        isAtLimit,
        isLoading,
        refresh,
        cancelSubscription,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used within SubscriptionProvider');
  return ctx;
}
