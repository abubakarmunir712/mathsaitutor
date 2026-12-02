import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { config } from './config.js';
import { AppModule } from './app.module.js';

async function bootstrap() {
  // rawBody is needed to verify Paystack webhook signatures.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: config.CLIENT_URL, credentials: true });
  app.setGlobalPrefix('api', { exclude: ['health'] });
  app.useBodyParser('json', { limit: '200kb' });
  app.enableShutdownHooks();
  await app.listen(config.PORT);
  Logger.log(`API listening on :${config.PORT}`, 'Bootstrap');
}
await bootstrap();
