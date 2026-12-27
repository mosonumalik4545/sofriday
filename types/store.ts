
export interface Product {
  id: string;
  title: string;
  name?: string;
  description?: string;
  image?: string;
  images?: string[];
  videoUrl?: string;
  reelUrl?: string;
  instagramUrl?: string;
  affiliateUrl?: string;
  productUrl?: string;
  price?: number | string;
  originalPrice?: number | string;
  currency?: string;
  categoryId?: string;
  brandId?: string;
  country?: string;
  isViral?: boolean;
  isLatest?: boolean;
  isTop?: boolean;
  isTrending?: boolean;
  isFeatured?: boolean;
  isPinned?: boolean;
  isVisible?: boolean;
  [key: string]: any;
}

export interface Category {
  id: string;
  name: string;
  title?: string;
  image?: string;
  order?: number;
  isVisible?: boolean;
  [key: string]: any;
}

export interface Brand {
  id: string;
  name: string;
  logo?: string;
  [key: string]: any;
}

export interface Country {
  id: string;
  name: string;
  code?: string;
  flag?: string;
  [key: string]: any;
}

export interface StoreSettings {
  [key: string]: any;
}

export interface StoreAd {
  id: string;
  [key: string]: any;
}

