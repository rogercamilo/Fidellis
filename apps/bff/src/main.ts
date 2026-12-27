import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // Origens permitidas: app do tenant (web) + área privativa de super-admin.
  // Inclui tanto localhost:3001 quanto admin.localhost:3001 (dev pode usar qualquer um).
  const origins = Array.from(
    new Set([
      process.env.WEB_ORIGIN ?? 'http://localhost:3000',
      process.env.ADMIN_ORIGIN ?? 'http://admin.localhost:3001',
      'http://localhost:3001',
      'http://admin.localhost:3001',
    ]),
  );
  app.enableCors({ origin: origins, credentials: true });

  const port = Number(process.env.BFF_PORT ?? 4000);
  await app.listen(port);
  console.log(`Fidellis BFF ouvindo em http://localhost:${port}`);
}

void bootstrap();
