import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import type { Express, NextFunction, Request, Response } from "express";
import helmet from "helmet";
import "reflect-metadata";
import { AppModule } from "./app.module";
import { config } from "./config/config";
import { DatabaseService } from "./infrastructure/database/database.service";
import { MarketTickersService } from "./modules/market-tickers/services/market-tickers.service";
import { BackendPingService } from "./modules/health/backend-ping.service";
const withdrawalPath = /^\/api\/v1\/withdrawals\/?$/i;

async function bootstrap() {
  const cfg = config();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ["log", "error", "warn"],
    bodyParser: true,
  });
  app.setGlobalPrefix("api/v1");
  app.enableCors({ origin: ["http://localhost:3000"], credentials: true });
  app.use(cookieParser());
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "POST" && withdrawalPath.test(req.path)) {
      // JSON keeps cross-origin browser requests subject to CORS preflight.
      if (!req.is("application/json"))
        return res.status(415).json({ message: "Send withdrawal details as application/json." });
      return next();
    }
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("x-app-request") !== "sandbox"
    )
      return res
        .status(403)
        .json({ message: "X-App-Request: sandbox required" });
    next();
  });
  await app.get(DatabaseService).init();
  app.get(MarketTickersService).startSimulation();
  const options = new DocumentBuilder()
    .setTitle("API")
    .setDescription(
      "Sign in using HTTP-only cookies. Submit withdrawals as JSON. Other mutations use the X-App-Request header.",
    )
    .setVersion("1.3")
    .addCookieAuth("lab_access", { type: "apiKey", in: "cookie" }, "lab_access")
    .build();
  const doc = SwaggerModule.createDocument(app, options);
  const expressApp = app.getHttpAdapter().getInstance() as Express;
  expressApp.get("/", (_req, res) => {
    res.json({ ok: true });
  });
  expressApp.get("/docs-json", (_req, res) => {
    res.json(doc);
  });
  expressApp.get("/docs", (_req, res) => {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline' https://cdn.jsdelivr.net; img-src data:; connect-src 'self'; font-src https://cdn.jsdelivr.net; frame-ancestors 'none'; base-uri 'none'",
    );
    res
      .type("html")
      .send(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Hantecctrade API</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css"></head><body style="margin:0"><div id="swagger-ui">Loading documentation…</div><script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script><script>window.onload=function(){if(typeof SwaggerUIBundle==='undefined'){document.getElementById('swagger-ui').textContent='Swagger assets could not load.';return;}SwaggerUIBundle({url:'/docs-json',dom_id:'#swagger-ui',deepLinking:true,persistAuthorization:false,validatorUrl:null,requestInterceptor:function(r){var path=new URL(r.url,window.location.href).pathname;if(String(r.method).toUpperCase()!=='POST'||!${withdrawalPath}.test(path)){r.headers=r.headers||{};r.headers['X-App-Request']='sandbox';}return r;}});};</script></body></html>`,
      );
  });
  app.enableShutdownHooks();
  await app.listen(cfg.port, "0.0.0.0");
  if (process.env.VERCEL !== "1") {
    const baseUrl =
      process.env.BACKEND_BASE_URL ||
      process.env.RENDER_EXTERNAL_URL ||
      (await app.getUrl());
    app.get(BackendPingService).start(baseUrl);
  }
  console.log(`Backend running on port ${cfg.port}; Swagger: /docs`);
}
bootstrap().catch((error: unknown) => {
  const reason =
    error instanceof Error
      ? error.message.replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, "$1[redacted]@")
      : "Unknown startup error";
  console.error("Startup failed:", reason);
  process.exitCode = 1;
});
