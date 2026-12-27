
export type SupportedLocale = 'en' | 'hi';

export const LOCALE_OPTIONS: {
  value: SupportedLocale;
  label: string;
  nativeLabel: string;
}[] = [
  {
    value: 'en',
    label: 'English',
    nativeLabel: 'English',
  },
  {
    value: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
  },
];

const translations: Record<SupportedLocale, Record<string, string>> = {
  en: {
    home: 'Home',
    search: 'Search',
    categories: 'Categories',
    explore: 'Explore',
    deals: 'Deals',
    latest: 'Latest',
    trending: 'Trending',
    viral: 'Viral',
    top: 'Top Products',
    viewProduct: 'View Product',
    buyNow: 'Buy Now',
    save: 'Save',
    saved: 'Saved',
    loading: 'Loading...',
    noProducts: 'No products found',
  },
  hi: {
    home: 'होम',
    search: 'खोजें',
    categories: 'कैटेगरी',
    explore: 'एक्सप्लोर',
    deals: 'ऑफर्स',
    latest: 'नए प्रोडक्ट',
    trending: 'ट्रेंडिंग',
    viral: 'वायरल',
    top: 'टॉप प्रोडक्ट्स',
    viewProduct: 'प्रोडक्ट देखें',
    buyNow: 'अभी खरीदें',
    save: 'सेव करें',
    saved: 'सेव किया गया',
    loading: 'लोड हो रहा है...',
    noProducts: 'कोई प्रोडक्ट नहीं मिला',
  },
};

export function t(key: string, locale: string = 'en'): string {
  const selectedLocale: SupportedLocale = locale === 'hi' ? 'hi' : 'en';
  return translations[selectedLocale][key] ?? translations.en[key] ?? key;
}

export function getLocale(): SupportedLocale {
  try {
    return localStorage.getItem('sofriday_locale_pref_v1') === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}

export function setLocale(locale: SupportedLocale): void {
  try {
    localStorage.setItem('sofriday_locale_pref_v1', locale);
  } catch (error) {
    console.error('Unable to save locale:', error);
  }
}
