import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useAuth } from './AuthContext';
import { apiUrl } from '@/utils/apiBase';
import { messageFromErrorBody } from '@/utils/errorMessage';

const getBase = () => apiUrl('/api/subscription');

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
  /** Returns a Stripe Checkout URL for upgrading to Pro. */
  startCheckout: (interval?: 'month' | 'year') => Promise<string>;
  /** Returns a Stripe billing-portal URL for managing the subscription. */
  openBillingPortal: () => Promise<string>;
  /** Re-syncs the plan from Stripe (call after returning from checkout). */
  syncAfterCheckout: () => Promise<void>;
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
      const body = await res.json().catch(() => ({})) as Record<string, unknown>;
      throw new Error(messageFromErrorBody(res.status, body) ?? 'Cancel failed');
    }
    await fetchSubscription(token);
  }, [token, fetchSubscription]);

  const startCheckout = useCallback(async (interval: 'month' | 'year' = 'month') => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch(`${getBase()}/upgrade`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ interval }),
    });
    const body = await res.json().catch(() => ({})) as { checkoutUrl?: string } & Record<string, unknown>;
    if (!res.ok || !body.checkoutUrl) {
      throw new Error(messageFromErrorBody(res.status, body) ?? 'Could not start checkout');
    }
    return body.checkoutUrl;
  }, [token]);

  const openBillingPortal = useCallback(async () => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch(`${getBase()}/portal`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    const body = await res.json().catch(() => ({})) as { portalUrl?: string } & Record<string, unknown>;
    if (!res.ok || !body.portalUrl) {
      throw new Error(messageFromErrorBody(res.status, body) ?? 'Could not open billing portal');
    }
    return body.portalUrl;
  }, [token]);

  const syncAfterCheckout = useCallback(async () => {
    if (!token) return;
    try {
      await fetch(`${getBase()}/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
    } catch {
      // Non-fatal — /me below also syncs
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
        startCheckout,
        openBillingPortal,
        syncAfterCheckout,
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
