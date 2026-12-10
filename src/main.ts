import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://maxx-business.vercel.app',
];

const VERCEL_PREVIEW_ORIGIN_REGEX =
  /^https:\/\/maxx-business(?:-[a-z0-9-]+)?\.vercel\.app$/i;

export function resolveCorsConfig(corsOriginEnv?: string): CorsOptions {
  const parsedOrigins = (corsOriginEnv ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);

  const allowedOrigins =
    parsedOrigins.length > 0 ? parsedOrigins : DEFAULT_CORS_ORIGINS;

  const allowVercelPreviews = allowedOrigins.includes(
    'https://maxx-business.vercel.app',
  );

  const origin: CorsOptions['origin'] = allowedOrigins.includes('*')
    ? true
    : (requestOrigin, callback) => {
        if (!requestOrigin) {
          callback(null, true);
          return;
        }

        const normalizedOrigin = requestOrigin.trim().replace(/\/+$/, '');
        const isAllowed =
          allowedOrigins.includes(normalizedOrigin) ||
          (allowVercelPreviews &&
            VERCEL_PREVIEW_ORIGIN_REGEX.test(normalizedOrigin));

        callback(null, isAllowed);
      };

  return {
    origin,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Apollo-Require-Preflight',
    ],
  };
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.enableCors(resolveCorsConfig(process.env.CORS_ORIGIN));

  const port = Number(process.env.PORT) || 4000;
  await app.listen(port);
}

if (require.main === module) {
  bootstrap();
}
