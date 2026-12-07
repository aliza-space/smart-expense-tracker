import { createHash } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { parse } from "csv-parse/sync";
import { RecurrenceFrequency, TransactionType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./prisma.js";
import { HttpError } from "./errors.js";
import { suggestCategory } from "./categorizer.js";

export const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype !== "text/csv" && file.mimetype !== "application/vnd.ms-excel" && !file.originalname.toLowerCase().endsWith(".csv")) {
      callback(new HttpError(415, "INVALID_FILE_TYPE", "Upload a CSV file"));
      return;
    }
    callback(null, true);
  },
});
const idSchema = z.string().min(1).max(64);
const currencySchema = z.string().regex(/^[A-Z]{3}$/);
const amountSchema = z.coerce.number().finite().positive().max(99999999999);
const transactionCreate = z.object({
  type: z.nativeEnum(TransactionType),
  amount: amountSchema,
  description: z.string().trim().min(1).max(240),
  date: z.coerce.date(),
  categoryId: idSchema.nullable().optional(),
  accountId: idSchema.nullable().optional(),
  originalCurrency: currencySchema.optional(),
  conversionRate: z.coerce.number().positive().max(100000000).optional(),
  merchant: z.string().trim().max(120).nullable().optional(),
});
const categoryInput = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.nativeEnum(TransactionType),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  icon: z.string().trim().min(1).max(32).optional(),
});
const accountInput = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["CASH", "BANK", "CREDIT", "INVESTMENT", "OTHER"]),
  openingBalance: z.coerce.number().finite().optional(),
});
const budgetInput = z.object({
  name: z.string().trim().min(1).max(80),
  categoryId: idSchema.nullable().optional(),
  amount: amountSchema,
  currency: currencySchema.optional(),
  period: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]).default("MONTHLY"),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().nullable().optional(),
});
const recurringInput = z.object({
  description: z.string().trim().min(1).max(240),
  amount: amountSchema,
  currency: currencySchema.optional(),
  type: z.nativeEnum(TransactionType),
  categoryId: idSchema.nullable().optional(),
  frequency: z.nativeEnum(RecurrenceFrequency),
  nextRunAt: z.coerce.date(),
  active: z.boolean().optional(),
});

function userId(req: Parameters<Parameters<typeof router.get>[1]>[0]): string {
  if (!req.userId) throw new HttpError(401, "UNAUTHORIZED", "Authentication is required");
  return req.userId;
}

function pageQuery(query: Record<string, unknown>) {
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }).parse(query);
}

async function assertCategory(user: string, categoryId: string | null | undefined, type?: TransactionType) {
  if (!categoryId) return;
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId: user } });
  if (!category || (type && category.type !== type)) {
    throw new HttpError(400, "INVALID_CATEGORY", "Category does not belong to this user or has the wrong type");
  }
}

async function assertAccount(user: string, accountId: string | null | undefined) {
  if (!accountId) return;
  const account = await prisma.account.findFirst({ where: { id: accountId, userId: user } });
  if (!account) throw new HttpError(400, "INVALID_ACCOUNT", "Account does not belong to this user");
}

async function exchangeRate(from: string, to: string, requested?: number) {
  if (requested) return requested;
  if (from === to) return 1;
  const rate = await prisma.exchangeRate.findFirst({
    where: { fromCurrency: from, toCurrency: to },
    orderBy: { effectiveAt: "desc" },
  });
  if (!rate) throw new HttpError(400, "EXCHANGE_RATE_REQUIRED", `No exchange rate available for ${from} to ${to}`);
  return Number(rate.rate);
}

router.get("/transactions", async (req, res) => {
  const ownerId = userId(req);
  const pagination = pageQuery(req.query as Record<string, unknown>);
  const filters = z.object({
    type: z.nativeEnum(TransactionType).optional(),
    categoryId: idSchema.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    search: z.string().trim().max(120).optional(),
  }).parse(req.query);
  const where = {
    userId: ownerId,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.from || filters.to ? { date: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } } : {}),
    ...(filters.search ? { OR: [{ description: { contains: filters.search, mode: "insensitive" as const } }, { merchant: { contains: filters.search, mode: "insensitive" as const } }] } : {}),
  };
  const [data, total] = await prisma.$transaction([
    prisma.transaction.findMany({ where, include: { category: true, account: true }, orderBy: { date: "desc" }, skip: (pagination.page - 1) * pagination.limit, take: pagination.limit }),
    prisma.transaction.count({ where }),
  ]);
  res.json({ data, meta: { ...pagination, total, pages: Math.ceil(total / pagination.limit) } });
});

router.post("/transactions", async (req, res) => {
  const ownerId = userId(req);
  const input = transactionCreate.parse(req.body);
  await assertCategory(ownerId, input.categoryId, input.type);
  await assertAccount(ownerId, input.accountId);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  const currency = input.originalCurrency ?? user.baseCurrency;
  const rate = await exchangeRate(currency, user.baseCurrency, input.conversionRate);
  const categoryId = input.categoryId ?? (input.type === "EXPENSE"
    ? suggestCategory(input.description, await prisma.category.findMany({ where: { userId: ownerId, type: "EXPENSE" } }))
    : null);
  const data = await prisma.transaction.create({
    data: {
      userId: ownerId,
      accountId: input.accountId,
      categoryId,
      type: input.type,
      amount: input.amount,
      originalCurrency: currency,
      baseCurrency: user.baseCurrency,
      conversionRate: rate,
      baseAmount: input.amount * rate,
      description: input.description,
      merchant: input.merchant,
      date: input.date,
    },
    include: { category: true, account: true },
  });
  res.status(201).json({ data });
});

router.get("/transactions/:id", async (req, res) => {
  const data = await prisma.transaction.findFirst({ where: { id: req.params.id, userId: userId(req) }, include: { category: true, account: true } });
  if (!data) throw new HttpError(404, "NOT_FOUND", "Transaction not found");
  res.json({ data });
});

router.patch("/transactions/:id", async (req, res) => {
  const ownerId = userId(req);
  const existing = await prisma.transaction.findFirst({ where: { id: req.params.id, userId: ownerId } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Transaction not found");
  const input = transactionCreate.partial().parse(req.body);
  const nextType = input.type ?? existing.type;
  const requestedCategoryId = input.categoryId === undefined
    ? (nextType === existing.type ? existing.categoryId : null)
    : input.categoryId;
  await assertCategory(ownerId, requestedCategoryId, nextType);
  await assertAccount(ownerId, input.accountId);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  const amount = input.amount ?? Number(existing.amount);
  const currency = input.originalCurrency ?? existing.originalCurrency;
  const rate = await exchangeRate(
    currency,
    user.baseCurrency,
    input.conversionRate ?? (currency === existing.originalCurrency ? Number(existing.conversionRate) : undefined),
  );
  const data = await prisma.transaction.update({
    where: { id: existing.id },
    data: {
      ...input,
      amount,
      categoryId: requestedCategoryId,
      accountId: input.accountId === undefined ? existing.accountId : input.accountId,
      originalCurrency: currency,
      baseCurrency: user.baseCurrency,
      conversionRate: rate,
      baseAmount: amount * rate,
    },
    include: { category: true, account: true },
  });
  res.json({ data });
});

router.delete("/transactions/:id", async (req, res) => {
  const result = await prisma.transaction.deleteMany({ where: { id: req.params.id, userId: userId(req) } });
  if (!result.count) throw new HttpError(404, "NOT_FOUND", "Transaction not found");
  res.json({ data: { deleted: true } });
});

router.get("/accounts", async (req, res) => {
  const data = await prisma.account.findMany({
    where: { userId: userId(req) },
    orderBy: { name: "asc" },
  });
  res.json({ data });
});

router.post("/accounts", async (req, res) => {
  const ownerId = userId(req);
  const input = accountInput.parse(req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  const data = await prisma.account.create({
    data: {
      ...input,
      currency: user.baseCurrency,
      openingBalance: input.openingBalance ?? 0,
      userId: ownerId,
    },
  });
  res.status(201).json({ data });
});

router.patch("/accounts/:id", async (req, res) => {
  const ownerId = userId(req);
  const existing = await prisma.account.findFirst({ where: { id: req.params.id, userId: ownerId } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Account not found");
  const input = accountInput.partial().parse(req.body);
  const data = await prisma.account.update({ where: { id: existing.id }, data: input });
  res.json({ data });
});

router.delete("/accounts/:id", async (req, res) => {
  const result = await prisma.account.deleteMany({ where: { id: req.params.id, userId: userId(req) } });
  if (!result.count) throw new HttpError(404, "NOT_FOUND", "Account not found");
  res.json({ data: { deleted: true } });
});

router.get("/categories", async (req, res) => {
  const ownerId = userId(req);
  const type = req.query.type ? z.nativeEnum(TransactionType).parse(req.query.type) : undefined;
  const data = await prisma.category.findMany({ where: { userId: ownerId, ...(type ? { type } : {}) }, orderBy: [{ type: "asc" }, { name: "asc" }] });
  res.json({ data });
});

router.post("/categories", async (req, res) => {
  const ownerId = userId(req);
  const input = categoryInput.parse(req.body);
  const data = await prisma.category.create({ data: { ...input, userId: ownerId } });
  res.status(201).json({ data });
});

router.patch("/categories/:id", async (req, res) => {
  const ownerId = userId(req);
  const input = categoryInput.partial().parse(req.body);
  const existing = await prisma.category.findFirst({ where: { id: req.params.id, userId: ownerId } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Category not found");
  const newType = input.type ?? existing.type;
  if (input.type && input.type !== existing.type) {
    const [transactions, budgets, recurring] = await Promise.all([
      prisma.transaction.count({ where: { categoryId: existing.id, userId: ownerId } }),
      prisma.budget.count({ where: { categoryId: existing.id, userId: ownerId } }),
      prisma.recurringRule.count({ where: { categoryId: existing.id, userId: ownerId } }),
    ]);
    const linked = transactions + budgets + recurring;
    if (linked) throw new HttpError(409, "CATEGORY_IN_USE", "Cannot change the type of a category with transactions");
  }
  const data = await prisma.category.update({ where: { id: existing.id }, data: { ...input, type: newType } });
  res.json({ data });
});

router.delete("/categories/:id", async (req, res) => {
  const result = await prisma.category.deleteMany({ where: { id: req.params.id, userId: userId(req) } });
  if (!result.count) throw new HttpError(404, "NOT_FOUND", "Category not found");
  res.json({ data: { deleted: true } });
});

router.get("/budgets", async (req, res) => {
  const ownerId = userId(req);
  const budgets = await prisma.budget.findMany({ where: { userId: ownerId }, include: { category: true }, orderBy: { startDate: "desc" } });
  const data = await Promise.all(budgets.map(async (budget) => {
    const spent = await prisma.transaction.aggregate({
      where: {
        userId: ownerId,
        type: "EXPENSE",
        date: { gte: budget.startDate, ...(budget.endDate ? { lte: budget.endDate } : {}) },
        ...(budget.categoryId ? { categoryId: budget.categoryId } : {}),
        baseCurrency: budget.currency,
      },
      _sum: { baseAmount: true },
    });
    return { ...budget, spent: spent._sum.baseAmount ?? 0 };
  }));
  res.json({ data });
});

router.post("/budgets", async (req, res) => {
  const ownerId = userId(req);
  const input = budgetInput.parse(req.body);
  await assertCategory(ownerId, input.categoryId, "EXPENSE");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  if (input.currency && input.currency !== user.baseCurrency) throw new HttpError(400, "INVALID_BUDGET_CURRENCY", "Budget currency must match your base currency");
  const data = await prisma.budget.create({ data: { ...input, currency: user.baseCurrency, userId: ownerId } });
  res.status(201).json({ data });
});

router.patch("/budgets/:id", async (req, res) => {
  const ownerId = userId(req);
  const input = budgetInput.partial().parse(req.body);
  const existing = await prisma.budget.findFirst({ where: { id: req.params.id, userId: ownerId } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Budget not found");
  if (input.categoryId) await assertCategory(ownerId, input.categoryId, "EXPENSE");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  if (input.currency && input.currency !== user.baseCurrency) throw new HttpError(400, "INVALID_BUDGET_CURRENCY", "Budget currency must match your base currency");
  const data = await prisma.budget.update({ where: { id: existing.id }, data: input, include: { category: true } });
  res.json({ data });
});

router.delete("/budgets/:id", async (req, res) => {
  const result = await prisma.budget.deleteMany({ where: { id: req.params.id, userId: userId(req) } });
  if (!result.count) throw new HttpError(404, "NOT_FOUND", "Budget not found");
  res.json({ data: { deleted: true } });
});

router.get("/recurring", async (req, res) => {
  const data = await prisma.recurringRule.findMany({ where: { userId: userId(req) }, include: { category: true }, orderBy: { nextRunAt: "asc" } });
  res.json({ data });
});

router.post("/recurring", async (req, res) => {
  const ownerId = userId(req);
  const input = recurringInput.parse(req.body);
  await assertCategory(ownerId, input.categoryId, input.type);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  if (input.currency && input.currency !== user.baseCurrency) throw new HttpError(400, "INVALID_RECURRING_CURRENCY", "Recurring rule currency must match your base currency");
  const data = await prisma.recurringRule.create({ data: { ...input, currency: user.baseCurrency, userId: ownerId }, include: { category: true } });
  res.status(201).json({ data });
});

router.patch("/recurring/:id", async (req, res) => {
  const ownerId = userId(req);
  const input = recurringInput.partial().parse(req.body);
  const existing = await prisma.recurringRule.findFirst({ where: { id: req.params.id, userId: ownerId } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "Recurring rule not found");
  await assertCategory(ownerId, input.categoryId, input.type ?? existing.type);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  if (input.currency && input.currency !== user.baseCurrency) throw new HttpError(400, "INVALID_RECURRING_CURRENCY", "Recurring rule currency must match your base currency");
  const data = await prisma.recurringRule.update({ where: { id: existing.id }, data: input, include: { category: true } });
  res.json({ data });
});

router.delete("/recurring/:id", async (req, res) => {
  const result = await prisma.recurringRule.deleteMany({ where: { id: req.params.id, userId: userId(req) } });
  if (!result.count) throw new HttpError(404, "NOT_FOUND", "Recurring rule not found");
  res.json({ data: { deleted: true } });
});

router.get("/reports/summary", async (req, res) => {
  const ownerId = userId(req);
  const start = req.query.from ? z.coerce.date().parse(req.query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const end = req.query.to ? z.coerce.date().parse(req.query.to) : new Date();
  const [income, expenses, recent, user] = await Promise.all([
    prisma.transaction.aggregate({ where: { userId: ownerId, type: "INCOME", date: { gte: start, lte: end } }, _sum: { baseAmount: true } }),
    prisma.transaction.aggregate({ where: { userId: ownerId, type: "EXPENSE", date: { gte: start, lte: end } }, _sum: { baseAmount: true } }),
    prisma.transaction.findMany({ where: { userId: ownerId }, include: { category: true }, orderBy: { date: "desc" }, take: 5 }),
    prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } }),
  ]);
  const incomeTotal = Number(income._sum.baseAmount ?? 0);
  const expenseTotal = Number(expenses._sum.baseAmount ?? 0);
  res.json({ data: { currency: user.baseCurrency, income: incomeTotal, expenses: expenseTotal, balance: incomeTotal - expenseTotal, recent } });
});

router.get("/reports/cashflow", async (req, res) => {
  const ownerId = userId(req);
  const months = req.query.months ? z.coerce.number().int().min(1).max(24).parse(req.query.months) : 6;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
  const transactions = await prisma.transaction.findMany({ where: { userId: ownerId, date: { gte: start } }, select: { type: true, baseAmount: true, date: true } });
  const result = Array.from({ length: months }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth() + index, 1);
    return { month: date.toLocaleString("en", { month: "short", year: "2-digit" }), income: 0, expenses: 0 };
  });
  for (const transaction of transactions) {
    const index = (transaction.date.getFullYear() - start.getFullYear()) * 12 + transaction.date.getMonth() - start.getMonth();
    if (index >= 0 && index < result.length) result[index][transaction.type === "INCOME" ? "income" : "expenses"] += Number(transaction.baseAmount);
  }
  res.json({ data: result });
});

router.get("/reports/categories", async (req, res) => {
  const ownerId = userId(req);
  const from = req.query.from ? z.coerce.date().parse(req.query.from) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const to = req.query.to ? z.coerce.date().parse(req.query.to) : new Date();
  const transactions = await prisma.transaction.findMany({
    where: { userId: ownerId, type: "EXPENSE", date: { gte: from, lte: to } },
    include: { category: true },
  });
  const totals = new Map<string, { categoryId: string | null; name: string; color: string; amount: number }>();
  for (const transaction of transactions) {
    const key = transaction.categoryId ?? "uncategorized";
    const current = totals.get(key) ?? { categoryId: transaction.categoryId, name: transaction.category?.name ?? "Uncategorized", color: transaction.category?.color ?? "#94a3b8", amount: 0 };
    current.amount += Number(transaction.baseAmount);
    totals.set(key, current);
  }
  res.json({ data: [...totals.values()].sort((a, b) => b.amount - a.amount) });
});

router.post("/import/csv", upload.single("file"), async (req, res) => {
  const ownerId = userId(req);
  if (!req.file) throw new HttpError(400, "FILE_REQUIRED", "Choose a CSV file to upload");
  let rows: Array<Record<string, string>>;
  try {
    rows = parse(req.file.buffer, { columns: (headers: string[]) => headers.map((header) => header.trim().toLowerCase()), skip_empty_lines: true, trim: true, bom: true, relax_column_count: false });
  } catch {
    throw new HttpError(400, "INVALID_CSV", "CSV format is invalid or contains inconsistent columns");
  }
  if (rows.length > 5000) throw new HttpError(400, "TOO_MANY_ROWS", "A single import is limited to 5,000 records");
  if (!rows.length || !["date", "description", "amount", "currency"].every((key) => key in rows[0])) {
    throw new HttpError(400, "CSV_HEADERS_REQUIRED", "CSV must include date, description, amount, and currency columns");
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: ownerId }, select: { baseCurrency: true } });
  const categories = await prisma.category.findMany({ where: { userId: ownerId, type: "EXPENSE" } });
  const importErrors: Array<{ row: number; message: string }> = [];
  const records: Array<{ row: number; data: { userId: string; type: TransactionType; amount: number; originalCurrency: string; baseCurrency: string; conversionRate: number; baseAmount: number; description: string; date: Date; importKey: string; categoryId: string | null } }> = [];
  for (const [index, row] of rows.entries()) {
    const rowNumber = index + 2;
    const parsed = z.object({
      date: z.string().min(1),
      description: z.string().trim().min(1).max(240),
      amount: z.coerce.number().finite().refine((value) => value !== 0),
      currency: currencySchema,
    }).safeParse(row);
    if (!parsed.success) {
      importErrors.push({ row: rowNumber, message: "Invalid date, description, non-zero amount, or three-letter currency" });
      continue;
    }
    const date = new Date(parsed.data.date);
    if (Number.isNaN(date.getTime())) {
      importErrors.push({ row: rowNumber, message: "Date is not recognized" });
      continue;
    }
    let rate: number;
    try {
      rate = await exchangeRate(parsed.data.currency, user.baseCurrency);
    } catch {
      importErrors.push({ row: rowNumber, message: `No exchange rate available for ${parsed.data.currency} to ${user.baseCurrency}` });
      continue;
    }
    const amount = Math.abs(parsed.data.amount);
    const description = parsed.data.description;
    const type: TransactionType = parsed.data.amount < 0 ? "EXPENSE" : "INCOME";
    const key = createHash("sha256").update([date.toISOString().slice(0, 10), description.toLowerCase(), parsed.data.amount.toFixed(2), parsed.data.currency].join("|")).digest("hex");
    records.push({
      row: rowNumber,
      data: {
        userId: ownerId,
        type,
        amount,
        originalCurrency: parsed.data.currency,
        baseCurrency: user.baseCurrency,
        conversionRate: rate,
        baseAmount: amount * rate,
        description,
        date,
        importKey: key,
        categoryId: type === "EXPENSE" ? suggestCategory(description, categories) : null,
      },
    });
  }
  const existing = records.length ? await prisma.transaction.findMany({ where: { userId: ownerId, importKey: { in: records.map((record) => record.data.importKey) } }, select: { importKey: true } }) : [];
  const existingKeys = new Set(existing.map((item) => item.importKey));
  const seen = new Set<string>();
  const inserts = records.filter((record) => {
    if (existingKeys.has(record.data.importKey) || seen.has(record.data.importKey)) return false;
    seen.add(record.data.importKey);
    return true;
  });
  if (inserts.length) {
    await prisma.$transaction(inserts.map((record) => prisma.transaction.create({ data: record.data })));
  }
  res.status(201).json({ data: { imported: inserts.length, skipped: records.length - inserts.length, errors: importErrors } });
});
