import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { HttpRequestLoggingInterceptor } from './common/interceptors/http-logging-interceptor';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';
import { SocketIoAdapter } from './common/adapter/socket-io.adapter';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  const configService = app.get(ConfigService);

  app.use(cookieParser());

  app.use(requestIdMiddleware);

  app.useGlobalInterceptors(new HttpRequestLoggingInterceptor());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useWebSocketAdapter(
    new SocketIoAdapter(app, configService),
  );

  await app.listen(Number(configService.getOrThrow('PORT')));
}
bootstrap();
