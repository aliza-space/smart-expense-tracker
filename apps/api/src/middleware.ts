import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { HttpError } from "./errors.js";

export const requireAuth: RequestHandler = (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  const secret = process.env.JWT_SECRET;
  if (scheme !== "Bearer" || !token || !secret || secret.length < 32) {
    next(new HttpError(401, "UNAUTHORIZED", "A valid access token is required"));
    return;
  }
  try {
    const payload = jwt.verify(token, secret);
    if (typeof payload === "string" || typeof payload.sub !== "string") {
      throw new Error("Invalid token subject");
    }
    req.userId = payload.sub;
    next();
  } catch {
    next(new HttpError(401, "UNAUTHORIZED", "Access token is invalid or expired"));
  }
};
