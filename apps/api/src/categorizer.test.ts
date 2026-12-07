import { describe, expect, it } from "vitest";
import type { Category } from "@prisma/client";
import { suggestCategory } from "./categorizer.js";

const categories = [
  { id: "food-owner-a", name: "Food", type: "EXPENSE" },
  { id: "transport-owner-a", name: "Transport", type: "EXPENSE" },
  { id: "income-food", name: "Food", type: "INCOME" },
] as Category[];

describe("suggestCategory", () => {
  it("matches merchant keywords to the authenticated user's expense categories", () => {
    expect(suggestCategory("Ride with Uber", categories)).toBe("transport-owner-a");
    expect(suggestCategory("Zomato order", categories)).toBe("food-owner-a");
  });

  it("does not suggest an income category or an unavailable category", () => {
    expect(suggestCategory("Uber", categories.filter((category) => category.type === "INCOME"))).toBeNull();
    expect(suggestCategory("Rent", categories)).toBeNull();
  });
});
