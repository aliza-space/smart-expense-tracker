import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "./prisma.js";
import { HttpError } from "./errors.js";
import { requireAuth } from "./middleware.js";

const router = Router();
const authInput = z.object({
  email: z.string().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(72),
});
const registerInput = authInput.extend({
  name: z.string().trim().min(1).max(80),
  baseCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
});

function tokenFor(userId: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be configured with at least 32 characters");
  return jwt.sign({ sub: userId }, secret, { expiresIn: (process.env.JWT_EXPIRES_IN ?? "1d") as SignOptions["expiresIn"] });
}

function publicUser(user: { id: string; name: string; email: string; baseCurrency: string; createdAt: Date }) {
  return { id: user.id, name: user.name, email: user.email, baseCurrency: user.baseCurrency, createdAt: user.createdAt };
}

router.post("/register", async (req, res) => {
  const input = registerInput.parse(req.body);
  const passwordHash = await bcrypt.hash(input.password, 12);
  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        baseCurrency: input.baseCurrency ?? "INR",
        categories: {
          create: [
            { name: "Food", type: "EXPENSE", color: "#f59e0b", icon: "utensils" },
            { name: "Transport", type: "EXPENSE", color: "#3b82f6", icon: "car" },
            { name: "Shopping", type: "EXPENSE", color: "#8b5cf6", icon: "shopping-bag" },
            { name: "Housing", type: "EXPENSE", color: "#14b8a6", icon: "home" },
            { name: "Utilities", type: "EXPENSE", color: "#06b6d4", icon: "zap" },
            { name: "Health", type: "EXPENSE", color: "#ec4899", icon: "heart" },
            { name: "Other", type: "EXPENSE", color: "#64748b", icon: "circle" },
            { name: "Salary", type: "INCOME", color: "#22c55e", icon: "briefcase" },
            { name: "Other Income", type: "INCOME", color: "#10b981", icon: "plus-circle" },
          ],
        },
      },
    });
    res.status(201).json({ data: { user: publicUser(user), accessToken: tokenFor(user.id) } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new HttpError(409, "EMAIL_IN_USE", "An account with this email already exists");
    }
    throw error;
  }
});

router.post("/login", async (req, res) => {
  const input = authInput.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }
  res.json({ data: { user: publicUser(user), accessToken: tokenFor(user.id) } });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { id: true, name: true, email: true, baseCurrency: true, createdAt: true },
  });
  if (!user) throw new HttpError(404, "USER_NOT_FOUND", "User not found");
  res.json({ data: user });
});

export { router as authRouter, tokenFor };
