type NodeEnv = 'development' | 'test' | 'production';

export interface ApiConfig {
  nodeEnv: NodeEnv;
  port: number;
  webOrigin: string;
}

export function readApiConfig(env: NodeJS.ProcessEnv): ApiConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  if (
    nodeEnv !== 'development' &&
    nodeEnv !== 'test' &&
    nodeEnv !== 'production'
  ) {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  const rawPort = env.PORT || '3000';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const webOrigin = env.WEB_ORIGIN || 'http://localhost:5173';
  try {
    new URL(webOrigin);
  } catch {
    throw new Error('WEB_ORIGIN must be an absolute URL');
  }
  return { nodeEnv, port, webOrigin };
}

export interface AuthConfig {
  databaseUrl: string;
  jwtSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  googleCallbackUrl: string;
}

export function readAuthConfig(env: NodeJS.ProcessEnv): AuthConfig {
  const required = [
    'DATABASE_URL',
    'JWT_SECRET',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_LOGIN_CALLBACK_URL',
  ] as const;
  for (const key of required)
    if (!env[key]?.trim())
      throw new Error(`${key} is required for authentication`);
  if ((env.JWT_SECRET?.length ?? 0) < 32)
    throw new Error('JWT_SECRET must be at least 32 characters');
  return {
    databaseUrl: env.DATABASE_URL!,
    jwtSecret: env.JWT_SECRET!,
    googleClientId: env.GOOGLE_CLIENT_ID!,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET!,
    googleCallbackUrl: env.GOOGLE_LOGIN_CALLBACK_URL!,
  };
}

export function readRedisUrl(env: NodeJS.ProcessEnv): string {
  const value = env.REDIS_URL;
  if (!value?.trim())
    throw new Error('REDIS_URL is required for worker processing');
  try {
    new URL(value);
  } catch {
    throw new Error('REDIS_URL must be an absolute URL');
  }
  return value;
}
