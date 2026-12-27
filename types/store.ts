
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

