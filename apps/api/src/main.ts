import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import compression from "compression";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { EnvConfigService } from "./core/config/env.service";
import { ApiExceptionFilter } from "./common/filters/http-exception.filter";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["error", "warn", "log"],
  });

  const env = app.get(EnvConfigService);

  // Express performance & security middlewares
  app.disable("x-powered-by");
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(compression());
  app.use(cookieParser());

  // Decoupled frontend CORS configuration (supports credentials / httpOnly cookies)
  app.enableCors({
    origin: (origin, callback) => {
      if (
        !origin ||
        env.corsOrigins.includes("*") ||
        env.corsOrigins.includes(origin)
      ) {
        callback(null, true);
        return;
      }
      callback(null, !env.isProduction);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });

  app.setGlobalPrefix("api");
  app.useGlobalFilters(new ApiExceptionFilter());

  await app.listen(env.port, "0.0.0.0");
  console.log(
    `[ServiGastro API · KoreLabs S.A.S.] NestJS + Express escuchando en http://0.0.0.0:${env.port}/api`
  );
}

void bootstrap();
