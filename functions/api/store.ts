import storeSnapshot from '../../store.json';

export const onRequestGet = async () => {
  const snapshot = storeSnapshot as {
    settings?: Record<string, unknown>;
    ads?: unknown[];
    categories?: unknown[];
    products?: Array<Record<string, unknown>>;
  };

  const products = (snapshot.products || []).filter(
    (product) =>
      product.isArchived !== true &&
      product.isVisible !== false &&
      product.status !== 'draft'
  );

  return Response.json(
    {
      products,
      categories: snapshot.categories || [],
      brands: [],
      countries: [],
      settings: snapshot.settings || {},
      ads: snapshot.ads || [],
    },
    {
      headers: { 'Cache-Control': 'no-store' },
    }
  );
};
