import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { authRouter } from "./auth.js";
import { requireAuth } from "./middleware.js";
import { errorHandler, HttpError } from "./errors.js";
import { router as resourceRouter } from "./routes.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(",").map((origin) => origin.trim()) ?? "http://localhost:5173" }));
app.use(express.json({ limit: "100kb" }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/health", (_req, res) => res.json({ data: { status: "ok" } }));
app.use("/auth", authRouter);
app.use("/", requireAuth, resourceRouter);
app.use((_req, _res, next) => next(new HttpError(404, "NOT_FOUND", "Route not found")));
app.use(errorHandler);
