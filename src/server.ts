import express, { type Express, type Request, type Response } from "express";
import cors from "cors"
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.ts";
import { routerSheets } from "./routes/routes.sheet.ts";
import { routerWebhook } from "./routes/routes.webhook.ts";
import { routerOrgs } from "./routes/routes.orgs.ts";
import { requireAuth } from "./middlewares/auth.session.ts";
import { pinoHttp } from "pino-http";
import { logger } from "./lib/logger.ts";
import cookieParser from "cookie-parser";

const app: Express = express();

app.use(pinoHttp({ logger }));
app.use(cors({
  origin: process.env.NODE_ENV ? process.env.TRUSTED_ORIGINS : "http://localhost:5173",
  optionsSuccessStatus: 200,
  credentials: true,
}))

// auth
app.all("/api/v1/auth/{*any}", toNodeHandler(auth));

// parsers
app.use(express.json());
app.use(cookieParser());

// functionalities
app.use("/api/v1/google-sheets", requireAuth, routerSheets);
app.use("/api/v1/orgs", requireAuth, routerOrgs);
app.use("/api/v1/webhook", routerWebhook)
app.use("/api/v1/test", (req, res) => res.json("Everything running"))

app.listen(3000);
