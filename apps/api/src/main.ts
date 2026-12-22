import 'reflect-metadata';
import { readApiConfig } from '@momentra/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

export async function createApi() {
  const { webOrigin } = readApiConfig(process.env);
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  app.use(
    (
      request: {
        method: string;
        headers: {
          origin?: string;
          referer?: string;
          cookie?: string;
          'sec-fetch-site'?: string;
        };
      },
      response: { status: (code: number) => { json: (body: object) => void } },
      next: () => void,
    ) => {
      if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method))
        return next();
      const origin = request.headers.origin;
      let refererOrigin: string | null = null;
      if (request.headers.referer) {
        try {
          refererOrigin = new URL(request.headers.referer).origin;
        } catch {
          refererOrigin = null;
        }
      }
      if (
        request.headers['sec-fetch-site'] === 'cross-site' ||
        (origin !== undefined && origin !== webOrigin) ||
        (Boolean(request.headers.cookie) &&
          !origin &&
          refererOrigin !== webOrigin)
      ) {
        response.status(403).json({ message: 'Origin is not allowed' });
        return;
      }
      next();
    },
  );
  app.enableCors({
    origin: webOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  });
  return app;
}

async function bootstrap(): Promise<void> {
  const { port, nodeEnv } = readApiConfig(process.env);
  const app = await createApi();
  app.enableShutdownHooks();

  try {
    await app.listen(port, nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1');
  } catch (error) {
    await app.close();
    throw error;
  }
}

if (require.main === module) {
  void bootstrap().catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : 'API startup failed',
    );
    process.exitCode = 1;
  });
}
