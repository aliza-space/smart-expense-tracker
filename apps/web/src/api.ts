import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:4000",
  headers: { "Content-Type": "application/json" },
});

let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
  accessToken = token;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

export interface User {
  id: string;
  name: string;
  email: string;
  baseCurrency: string;
}

export interface Category {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  color: string;
}

export interface Transaction {
  id: string;
  type: "INCOME" | "EXPENSE";
  amount: string;
  baseAmount: string;
  baseCurrency: string;
  originalCurrency: string;
  description: string;
  merchant: string | null;
  date: string;
  category: Category | null;
  categoryId: string | null;
  account: Account | null;
  accountId: string | null;
}

export interface Budget {
  id: string;
  name: string;
  amount: string;
  currency: string;
  categoryId: string | null;
  category: Category | null;
  startDate: string;
  spent: string | number;
}

export interface Account {
  id: string;
  name: string;
  type: "CASH" | "BANK" | "CREDIT" | "INVESTMENT" | "OTHER";
  currency: string;
  openingBalance: string;
}

export interface RecurringRule {
  id: string;
  description: string;
  amount: string;
  currency: string;
  type: "INCOME" | "EXPENSE";
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  nextRunAt: string;
  active: boolean;
  categoryId: string | null;
  category: Category | null;
}

export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { error?: { message?: string } } } }).response;
    if (response?.data?.error?.message) return response.data.error.message;
  }
  return "Something went wrong. Please try again.";
}
