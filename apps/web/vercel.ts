const apiOrigin = process.env.API_ORIGIN;

if (!apiOrigin || !/^https:\/\/[^/]+$/.test(apiOrigin)) {
  throw new Error('API_ORIGIN must be an HTTPS origin without a path');
}

export const config = {
  rewrites: [
    {
      source: '/api/:path*',
      destination: `${apiOrigin}/api/:path*`,
    },
    { source: '/(.*)', destination: '/index.html' },
  ],
};
