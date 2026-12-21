export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

export interface CategoryGroup {
  key: string;
  title: string;
  categories: CategoryItem[];
}

interface GroupRule {
  key: string;
  title: string;
  /** Keywords matched against normalized category slug and name */
  keywords: string[];
  /** Preferred display ordering within the group based on keyword match index */
  order: string[];
}

const GROUP_RULES: GroupRule[] = [
  {
    key: "grocery-kitchen",
    title: "Grocery & Kitchen",
    keywords: [
      "atta",
      "rice",
      "grain",
      "flour",
      "dal",
      "pulse",
      "lentil",
      "oil",
      "ghee",
      "masala",
      "spice",
      "milk",
      "dairy",
      "butter",
      "cheese",
      "paneer",
      "curd",
      "egg",
      "sauce",
      "syrup",
      "spread",
      "jam",
      "pickle",
      "sugar",
      "salt",
      "dry-fruit",
      "nut",
      "vegetable",
      "fruit",
      "bakery",
      "bread",
      "breakfast",
      "cereal",
      "pasta",
      "noodle",
      "grocery",
      "kitchen",
      "staple",
    ],
    order: [
      "atta",
      "dal",
      "oil",
      "masala",
      "milk",
      "sauce",
      "vegetable",
      "fruit",
      "bakery",
    ],
  },
  {
    key: "snacks-drinks",
    title: "Snacks & Drinks",
    keywords: [
      "snack",
      "beverage",
      "drink",
      "tea",
      "coffee",
      "juice",
      "soda",
      "soft-drink",
      "water",
      "biscuit",
      "cookie",
      "chip",
      "namkeen",
      "chocolate",
      "candy",
      "sweet",
      "ice-cream",
      "bakery-snack",
      "energy",
      "health-drink",
      "malt",
    ],
    order: ["snack", "tea", "coffee", "beverage", "drink", "biscuit", "chocolate"],
  },
  {
    key: "household-personal-care",
    title: "Household & Personal Care",
    keywords: [
      "bath",
      "body",
      "soap",
      "shower",
      "hair",
      "shampoo",
      "skin",
      "face",
      "cream",
      "lotion",
      "oral",
      "tooth",
      "feminine",
      "sanitary",
      "health",
      "wellness",
      "medicine",
      "hygiene",
      "laundry",
      "detergent",
      "wash",
      "household",
      "clean",
      "home",
      "dish",
      "freshener",
      "baby",
      "diaper",
      "personal",
      "beauty",
      "cosmetic",
      "grooming",
      "fragrance",
      "deodorant",
    ],
    order: [
      "bath",
      "hair",
      "skin",
      "oral",
      "feminine",
      "health",
      "laundry",
      "household",
    ],
  },
];

function getOrderScore(normalized: string, order: string[]): number {
  const index = order.findIndex((token) => normalized.includes(token));
  return index === -1 ? order.length : index;
}

function classifyCategory(category: CategoryItem): string {
  const haystack = `${category.slug} ${category.name}`.toLowerCase();

  for (const rule of GROUP_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return rule.key;
    }
  }

  return "more-categories";
}

/**
 * Groups dynamically fetched database categories into storefront sections
 * without hardcoding category IDs, names, slugs, or duplicating records.
 */
export function groupCategories(categories: CategoryItem[]): CategoryGroup[] {
  const buckets = new Map<string, CategoryItem[]>();

  for (const category of categories) {
    const key = classifyCategory(category);
    const list = buckets.get(key) ?? [];
    list.push(category);
    buckets.set(key, list);
  }

  const groups: CategoryGroup[] = [];

  for (const rule of GROUP_RULES) {
    const items = buckets.get(rule.key);
    if (!items || items.length === 0) continue;

    const sorted = [...items].sort((a, b) => {
      const aNorm = `${a.slug} ${a.name}`.toLowerCase();
      const bNorm = `${b.slug} ${b.name}`.toLowerCase();
      const diff =
        getOrderScore(aNorm, rule.order) - getOrderScore(bNorm, rule.order);
      return diff !== 0 ? diff : a.name.trim().localeCompare(b.name.trim());
    });

    groups.push({
      key: rule.key,
      title: rule.title,
      categories: sorted,
    });
  }

  const unmatched = buckets.get("more-categories");
  if (unmatched && unmatched.length > 0) {
    groups.push({
      key: "more-categories",
      title: "More Categories",
      categories: [...unmatched].sort((a, b) =>
        a.name.trim().localeCompare(b.name.trim())
      ),
    });
  }

  return groups;
}
