export interface Product {
  id: string;
  title: string;
  description: string;
  category: string;
  platform: 'aliexpress' | 'amazon' | 'shopify' | 'tiktok';
  price: number;
  priceMin: number;
  priceMax: number;
  imageUrl?: string;
  aiScore: number;
  trendScore: number;
  saturationScore: number;
  growthPercent: number;
  monthlyOrders: number;
  totalOrders: number;
  revenueEstimate: number;
  profitMarginEst: number;
  competitorCount: number;
  reviewCount: number;
  reviewAvg: number;
  shippingDays: number;
  countryOrigin: string;
  isHot: boolean;
  isTrending: boolean;
  tags: string[];
  supplierName: string;
  trendDirection: 'up' | 'down' | 'stable';
  saturationLevel: 'low' | 'medium' | 'high';
  trendHistory: number[];
  pickReason?: string;
}

export interface Ad {
  id: string;
  platform: 'facebook' | 'tiktok' | 'instagram' | 'pinterest' | 'youtube';
  advertiserName: string;
  advertiserDomain: string;
  adType: 'image' | 'video' | 'carousel';
  headline: string;
  bodyText: string;
  imageUrl?: string;
  estimatedSpend: number;
  likesCount: number;
  sharesCount: number;
  commentsCount: number;
  runningDays: number;
  isStillRunning: boolean;
  targetCountries: string[];
  category: string;
  engagementRate: number;
  productTitle: string;
  ctaText: string;
  estimatedConversions: number;
}

export interface Competitor {
  id: string;
  name: string;
  domain: string;
  monthlyTrafficEst: number;
  monthlyRevenueEst: number;
  productCount: number;
  trafficGrowth30d: number;
  revenueGrowth30d: number;
  topCategories: string[];
  shopifyTheme?: string;
  country: string;
  trackingPixels: {
    facebook?: boolean;
    tiktok?: boolean;
    google?: boolean;
  };
  techStack: string[];
  avgProductPrice: number;
  bestSellerTitle: string;
  adSpendEst: number;
}

export interface MarketInsight {
  title: string;
  description: string;
  trend: 'up' | 'down' | 'neutral';
  category: string;
  urgency: 'high' | 'medium' | 'low';
}

export interface DashboardStats {
  productsTracked: number;
  trendingToday: number;
  newOpportunities: number;
  avgProfitMargin: number;
  hotCategories: string[];
  totalAdsTracked: number;
  activeStores: number;
  marketGrowthPct: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface SavedProduct {
  productId: string;
  savedAt: string;
  notes?: string;
}

export type FilterPlatform = 'all' | 'aliexpress' | 'amazon' | 'shopify' | 'tiktok';
export type FilterSaturation = 'all' | 'low' | 'medium' | 'high';

export interface ProductFilters {
  platform: FilterPlatform;
  category: string;
  minAiScore: number;
  maxPrice: number;
  minProfit: number;
  saturation: FilterSaturation;
  country: string;
}
