
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CAD' | 'AUD';

export type SupportedLocale = 'en' | 'hi' | 'es' | 'ar';

export type ProductStatus = 'active' | 'draft' | 'archived';

export type ListingDurationOption =
  | '1_week'
  | '2_weeks'
  | '1_month'
  | '3_months'
  | '1_year'
  | 'custom';

export type ShoppingLinkType =
  | 'amazon'
  | 'flipkart'
  | 'meesho'
  | 'instagram_post'
  | 'instagram_reel'
  | 'other_store'
  | 'custom';

export type CtaLabel = 'Buy Now' | 'Check Deal' | 'Shop Now';

export type AdType = 'image' | 'video';

export type AdPlacement = 'top_banner' | 'in_grid' | 'bottom_banner';

export interface DailyMetric {
  date: string;
  views: number;
  detailVisits: number;
  instagramClicks: number;
  shoppingClicks: number;
}

export interface ProductLinkItem {
  label?: string;
  url?: string;
  type?: string;
  [key: string]: any;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  reelCode?: string;
  priceInr: number;
  originalPriceInr?: number;
  currency: CurrencyCode;
  categoryId: string;
  brand?: string;
  countryCode: string;
  imageUrl: string;
  galleryUrls?: string[];
  highlightTag: string;
  description: string;
  specs: string[];
  instagramPostUrl?: string;
  reelUrl?: string;
  destinationUrl: string;
  shoppingLinkType: ShoppingLinkType;
  ctaLabel: CtaLabel;
  status: ProductStatus;
  listingDuration: ListingDurationOption;
  customDurationDays?: number;
  expiresAt?: string;
  createdAt: string;
  publishedAt?: string;
  updatedAt?: string;
  archivedAt?: string;
  restoredAt?: string;
  isArchived: boolean;
  isVisible: boolean;
  isViral: boolean;
  viralOverride?: 'auto' | 'approved' | 'rejected';
  isLatest: boolean;
  latestOverride?: 'auto' | 'included' | 'excluded';
  isTop: boolean;
  topOverride?: 'auto' | 'promoted' | 'rejected';
  isTrending: boolean;
  isFeatured: boolean;
  isPinned: boolean;
  seoTitle?: string;
  seoDescription?: string;
  views?: number;
  detailVisits?: number;
  instagramClicks?: number;
  buyClicks?: number;
  dailyMetrics?: DailyMetric[];
  [key: string]: any;
}

export interface Category {
  id: string;
  name: string;
  title?: string;
  image?: string;
  order?: number;
  isVisible?: boolean;
  isAllCategory?: boolean;
  [key: string]: any;
}

export interface BrandItem {
  id: string;
  name: string;
  logo?: string;
  [key: string]: any;
}

export interface CountryItem {
  id: string;
  name: string;
  code: string;
  currency: CurrencyCode;
  flag?: string;
  [key: string]: any;
}

export interface SiteSettings {
  siteName?: string;
  tagline?: string;
  logoUrl?: string;
  faviconUrl?: string;
  canonicalBaseUrl?: string;
  defaultLocale?: SupportedLocale;
  defaultCurrency?: CurrencyCode;
  primaryColor?: string;
  secondaryColor?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  announcementText?: string;
  footerText?: string;
  [key: string]: any;
}

export interface AdItem {
  id: string;
  title: string;
  subtitle?: string;
  type: AdType;
  mediaUrl: string;
  posterUrl?: string;
  targetUrl?: string;
  ctaLabel: string;
  placement: AdPlacement;
  isActive: boolean;
  autoplayVideo?: boolean;
  impressions?: number;
  clicks?: number;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface PublicStoreData {
  products: Product[];
  categories: Category[];
  brands: BrandItem[];
  countries: CountryItem[];
  settings: SiteSettings;
  ads: AdItem[];
}

export const DEFAULT_BRANDS: BrandItem[] = [];

export const DEFAULT_COUNTRIES: CountryItem[] = [
  {
    id: 'country-in',
    name: 'India',
    code: 'IN',
    currency: 'INR',
    flag: '🇮🇳',
  },
  {
    id: 'country-global',
    name: 'Global',
    code: 'GLOBAL',
    currency: 'USD',
  },
];

export const DEFAULT_STORE_DATA: PublicStoreData = {
  products: [],
  categories: [
    {
      id: 'cat-home',
      name: 'Home',
      order: 0,
      isVisible: true,
    },
  ],
  brands: DEFAULT_BRANDS,
  countries: DEFAULT_COUNTRIES,
  settings: {
    siteName: 'Sofriday',
    defaultLocale: 'en',
    defaultCurrency: 'INR',
  },
  ads: [],
};

export const BUILTIN_PRODUCT_IMAGES = [
  {
    label: 'Watch',
    url: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400',
  },
  {
    label: 'Shoes',
    url: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400',
  },
  {
    label: 'Camera',
    url: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=400',
  },
];
