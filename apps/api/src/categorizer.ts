import type { Category } from "@prisma/client";

const keywordGroups: Array<{ category: string; keywords: string[] }> = [
  { category: "Transport", keywords: ["uber", "ola", "lyft", "taxi", "fuel", "petrol", "parking"] },
  { category: "Food", keywords: ["swiggy", "zomato", "restaurant", "cafe", "coffee", "grocery", "groceries"] },
  { category: "Shopping", keywords: ["amazon", "flipkart", "shopping", "store"] },
  { category: "Housing", keywords: ["rent", "mortgage"] },
  { category: "Utilities", keywords: ["electricity", "water", "internet", "utility", "gas bill"] },
];

export function suggestCategory(description: string, categories: Category[]): string | null {
  const normalized = description.toLowerCase();
  for (const group of keywordGroups) {
    if (!group.keywords.some((keyword) => normalized.includes(keyword))) continue;
    const category = categories.find(
      (item) => item.type === "EXPENSE" && item.name.toLowerCase() === group.category.toLowerCase(),
    );
    if (category) return category.id;
  }
  return null;
}
