import { existsSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";

const localEnvFile = resolve(process.cwd(), "../../.env");
if (existsSync(localEnvFile)) dotenv.config({ path: localEnvFile });

const { app } = await import("./app.js");
const { prisma } = await import("./prisma.js");

const port = Number(process.env.API_PORT ?? 4000);
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters");
}

const server = app.listen(port, () => {
  console.log(`Expense Tracker API listening on http://localhost:${port}`);
});

async function shutdown() {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
