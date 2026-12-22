export const secureCookieAttribute = () =>
  process.env.NODE_ENV === 'production' ? '; Secure' : '';
