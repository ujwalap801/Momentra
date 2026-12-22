const test = require('node:test');
const assert = require('node:assert/strict');
const { AuthController } = require('../dist/modules/auth/auth.controller.js');
const {
  CalendarIntegrationController,
} = require('../dist/modules/calendar/calendar.controller.js');

function response() {
  const headers = {};
  return {
    headers,
    setHeader(name, value) {
      headers[name] = value;
    },
    redirect() {},
  };
}

test('auth and calendar cookies are Secure in production and usable on local HTTP', async () => {
  const original = process.env.NODE_ENV;
  const auth = new AuthController({
    createOauthState: async () => ({
      cookie: 'state',
      authorizationUrl: '/oauth',
    }),
    refresh: async () => ({ accessToken: 'access', refreshToken: 'refresh' }),
    revoke: async () => {},
  });
  const calendar = new CalendarIntegrationController({
    connect: async () => ({ cookie: 'state', url: '/oauth' }),
  });
  try {
    for (const mode of ['development', 'production']) {
      process.env.NODE_ENV = mode;
      const login = response();
      await auth.google(login);
      const refreshed = response();
      await auth.refresh(
        { headers: { cookie: 'mc_refresh=token' } },
        refreshed,
      );
      const logout = response();
      await auth.logout({ headers: { cookie: 'mc_refresh=token' } }, logout);
      const connect = response();
      await calendar.connect({ userId: 'synthetic-owner' }, connect);
      const cookies = [
        login.headers['Set-Cookie'],
        ...refreshed.headers['Set-Cookie'],
        ...logout.headers['Set-Cookie'],
        connect.headers['Set-Cookie'],
      ];
      for (const cookie of cookies) {
        assert.match(cookie, /HttpOnly/);
        assert.equal(cookie.includes('; Secure'), mode === 'production');
      }
    }
  } finally {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  }
});
