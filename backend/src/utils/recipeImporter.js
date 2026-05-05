const crypto = require("crypto");

const FoodItem = require("../models/FoodItem");
const FoodReferenceItem = require("../models/FoodReferenceItem");
const { estimateReferenceNutrition } = require("./referenceNutrition");
const { AppError } = require("./response");

const FETCH_TIMEOUT_MS = 12000;
const JSON_LD_PATTERN = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const INGREDIENT_MARKUP_PATTERN = /itemprop=["']recipeIngredient["'][^>]*(?:content=["']([^"']+)["'][^>]*)?>([\s\S]*?)<\/[^>]+>/gi;
const PRIVATE_IPV4_PATTERN = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/;
const FRACTIONS = {
  "1/8": 0.125,
  "1/4": 0.25,
  "1/3": 0.333,
  "1/2": 0.5,
  "2/3": 0.667,
  "3/4": 0.75,
  "⅛": 0.125,
  "¼": 0.25,
  "⅓": 0.333,
  "½": 0.5,
  "⅔": 0.667,
  "¾": 0.75,
  "⅕": 0.2,
  "⅖": 0.4,
  "⅗": 0.6,
  "⅘": 0.8,
  "⅙": 0.167,
  "⅚": 0.833,
  "⅐": 0.143,
  "⅑": 0.111,
  "⅒": 0.1,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};
const HTML_ENTITIES = {
  "&amp;": "&",
  "&apos;": "'",
  "&#39;": "'",
  "&quot;": '"',
  "&nbsp;": " ",
  "&frac14;": "1/4",
  "&frac12;": "1/2",
  "&frac34;": "3/4",
  "&ndash;": "-",
  "&mdash;": "-",
};
const UNIT_DEFINITIONS = [
  { aliases: ["tablespoons", "tablespoon", "tbsp", "tbs"], canonical: "tbsp", kind: "volume", factor: 15 },
  { aliases: ["teaspoons", "teaspoon", "tsp"], canonical: "tsp", kind: "volume", factor: 5 },
  { aliases: ["milliliters", "milliliter", "ml"], canonical: "ml", kind: "volume", factor: 1 },
  { aliases: ["liters", "liter", "litres", "litre", "l"], canonical: "l", kind: "volume", factor: 1000 },
  { aliases: ["cups", "cup"], canonical: "cup", kind: "volume", factor: 240 },
  { aliases: ["fluid ounce", "fluid ounces", "fl oz"], canonical: "fl oz", kind: "volume", factor: 29.57 },
  { aliases: ["grams", "gram", "g"], canonical: "g", kind: "weight", factor: 1 },
  { aliases: ["kilograms", "kilogram", "kgs", "kg"], canonical: "kg", kind: "weight", factor: 1000 },
  { aliases: ["ounces", "ounce", "oz"], canonical: "oz", kind: "weight", factor: 28.35 },
  { aliases: ["pounds", "pound", "lbs", "lb"], canonical: "lb", kind: "weight", factor: 453.59 },
  { aliases: ["pinches", "pinch"], canonical: "pinch", kind: "count", factor: 0.36 },
  { aliases: ["dashes", "dash"], canonical: "dash", kind: "count", factor: 0.6 },
  { aliases: ["handfuls", "handful"], canonical: "handful", kind: "count", factor: 30 },
  { aliases: ["cloves", "clove"], canonical: "clove", kind: "count", factor: 5 },
  { aliases: ["slices", "slice"], canonical: "slice", kind: "count", factor: 30 },
  { aliases: ["pieces", "piece"], canonical: "piece", kind: "count", factor: 100 },
  { aliases: ["cans", "can"], canonical: "can", kind: "count", factor: 400 },
];
const DESCRIPTOR_PATTERN = /\b(fresh|chopped|diced|minced|crushed|ground|optional|divided|melted|softened|room temperature|large|small|medium|boneless|skinless|packed|loosely packed|to taste|for serving|for garnish|roughly|finely|thinly|sliced|cubed|peeled|seeded|drained|rinsed)\b/gi;
const PANTRY_FALLBACKS = [
  { name: "Olive Oil", aliases: ["olive oil", "extra virgin olive oil", "cooking oil"], category: "Pantry", calories: 884, protein: 0, carbs: 0, fat: 100, servingSize: 100, servingUnit: "g", emoji: "🫒", source: "pantry-fallback" },
  { name: "Tomato", aliases: ["tomatoes", "tomato", "diced tomatoes", "crushed tomatoes", "canned tomatoes"], category: "Vegetables", calories: 18, protein: 0.9, carbs: 3.9, fat: 0.2, servingSize: 100, servingUnit: "g", emoji: "🍅", source: "pantry-fallback" },
  { name: "Garlic", aliases: ["garlic", "garlic cloves"], category: "Vegetables", calories: 149, protein: 6.4, carbs: 33.1, fat: 0.5, servingSize: 100, servingUnit: "g", emoji: "🧄", source: "pantry-fallback" },
  { name: "Ginger", aliases: ["ginger", "fresh ginger"], category: "Vegetables", calories: 80, protein: 1.8, carbs: 17.8, fat: 0.8, servingSize: 100, servingUnit: "g", emoji: "🫚", source: "pantry-fallback" },
  { name: "Salt", aliases: ["salt", "kosher salt", "sea salt"], category: "Pantry", calories: 0, protein: 0, carbs: 0, fat: 0, servingSize: 100, servingUnit: "g", emoji: "🧂", source: "pantry-fallback" },
  { name: "Black Pepper", aliases: ["black pepper", "pepper"], category: "Pantry", calories: 251, protein: 10.4, carbs: 64, fat: 3.3, servingSize: 100, servingUnit: "g", emoji: "🌶️", source: "pantry-fallback" },
  { name: "All Purpose Flour", aliases: ["all purpose flour", "plain flour", "maida", "flour"], category: "Cereals & Grains", calories: 364, protein: 10.3, carbs: 76.3, fat: 1, servingSize: 100, servingUnit: "g", emoji: "🌾", source: "pantry-fallback" },
  { name: "Water", aliases: ["water"], category: "Beverages", calories: 0, protein: 0, carbs: 0, fat: 0, servingSize: 100, servingUnit: "ml", emoji: "💧", source: "pantry-fallback" },
];
const YOUTUBE_STOP_PATTERN = /\b(method|instructions|direction|directions|prep|preparation|how to make|procedure|steps|notes|tips|storage|nutrition|macros|calories|timestamps|time stamps)\b/i;
const YOUTUBE_IGNORED_LINE_PATTERN = /^(https?:\/\/|www\.|#|@|follow\b|subscribe\b|like\b|share\b|comment\b|watch\b|recipe link\b|full recipe\b|for business\b|business inquiries\b|music\b|song\b|camera\b|editing\b)/i;
const TIMESTAMP_PATTERN = /^\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–—]\s*|\s+)/;
const LIKELY_INGREDIENT_LINE_PATTERN = /((?:\d+\s+)?(?:\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓½⅔¾⅕⅖⅗⅘⅙⅚⅜⅝⅞]))\s*(cup|cups|tbsp|tablespoon|tablespoons|tsp|teaspoon|teaspoons|g|gram|grams|kg|ml|l|oz|ounce|ounces|lb|pound|pounds|clove|cloves|slice|slices|piece|pieces|can|cans|pinch|dash|handful)\b/i;
const INGREDIENT_HINT_PATTERN = /\b(salt|pepper|oil|olive oil|ghee|butter|garlic|ginger|onion|tomato|potato|carrot|spinach|paneer|tofu|chicken|egg|eggs|oats|rice|milk|curd|yogurt|cheese|banana|apple|flour|sugar|honey|cumin|turmeric|chili|paprika|coriander|peas|lentils|dal|beans|broccoli|capsicum)\b/i;

function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function roundCalories(value) {
  return Math.round(Number(value) || 0);
}

function decodeHtml(value) {
  return String(value || "").replace(
    /&amp;|&apos;|&#39;|&quot;|&nbsp;|&frac14;|&frac12;|&frac34;|&ndash;|&mdash;/g,
    (match) => HTML_ENTITIES[match] || match
  );
}

function stripHtml(value) {
  return decodeHtml(String(value || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function normalizeText(value) {
  return decodeHtml(String(value || ""))
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function singularize(token) {
  if (!token || token.length < 4) return token;
  if (token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.endsWith("oes")) return token.slice(0, -2);
  if (token.endsWith("ses")) return token.slice(0, -2);
  if (token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

function tokenize(value) {
  const normalized = normalizeText(value);
  if (!normalized) return [];

  const baseTokens = normalized.split(/\s+/).filter(Boolean);
  const singularTokens = baseTokens.map(singularize);
  return Array.from(new Set([...baseTokens, ...singularTokens]));
}

function getTypes(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.toLowerCase());
  if (value == null) return [];
  return [String(value).toLowerCase()];
}

function isRecipeNode(value) {
  return getTypes(value?.["@type"]).some((type) => type.includes("recipe"));
}

function flattenRecipeNodes(value, results = []) {
  if (!value) return results;
  if (Array.isArray(value)) {
    value.forEach((entry) => flattenRecipeNodes(entry, results));
    return results;
  }
  if (typeof value !== "object") return results;
  if (isRecipeNode(value)) results.push(value);
  if (Array.isArray(value["@graph"])) flattenRecipeNodes(value["@graph"], results);
  return results;
}

function extractMetaContent(html, key) {
  const pattern = new RegExp(`<meta[^>]+(?:property|name)=["']${key.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}["'][^>]+content=["']([^"']+)["'][^>]*>`, "i");
  const match = html.match(pattern);
  return match ? decodeHtml(match[1]).trim() : null;
}

function parseEmbeddedJson(raw) {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^<!--/, "")
    .replace(/-->$/, "")
    .replace(/^\s*\/\/<!\[CDATA\[/, "")
    .replace(/\s*\/\/\]\]>\s*$/, "")
    .replace(/;\s*$/, "");
  try {
    return JSON.parse(cleaned);
  } catch (_error) {
    return null;
  }
}

function pickBestRecipeNode(nodes) {
  return [...nodes].sort((a, b) => {
    const ingredientCountA = Array.isArray(a.recipeIngredient) ? a.recipeIngredient.length : 0;
    const ingredientCountB = Array.isArray(b.recipeIngredient) ? b.recipeIngredient.length : 0;
    const scoreA = ingredientCountA + (a.name ? 5 : 0);
    const scoreB = ingredientCountB + (b.name ? 5 : 0);
    return scoreB - scoreA;
  })[0];
}

function extractImageUrl(image) {
  if (!image) return null;
  if (typeof image === "string") return image;
  if (Array.isArray(image)) return extractImageUrl(image[0]);
  if (typeof image === "object") return image.url || image["@id"] || null;
  return null;
}

function parseNumberToken(value) {
  const cleaned = String(value || "").trim().replace(/,/g, "");
  if (!cleaned) return null;
  if (Object.prototype.hasOwnProperty.call(FRACTIONS, cleaned)) return FRACTIONS[cleaned];
  if (/^\d+\/\d+$/.test(cleaned)) {
    const [top, bottom] = cleaned.split("/").map(Number);
    if (bottom) return top / bottom;
  }
  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseQuantityExpression(value) {
  const normalized = decodeHtml(String(value || "")).replace(/–|—/g, "-").replace(/\s+/g, " ").trim();
  if (!normalized) return null;

  const rangeParts = normalized.split(/\s*(?:-|to)\s*/i);
  if (rangeParts.length === 2) {
    const first = parseQuantityExpression(rangeParts[0]);
    const second = parseQuantityExpression(rangeParts[1]);
    if (Number.isFinite(first) && Number.isFinite(second)) {
      return round1((first + second) / 2);
    }
  }

  const parts = normalized.split(" ");
  if (parts.length === 2) {
    const whole = parseNumberToken(parts[0]);
    const fraction = parseNumberToken(parts[1]);
    if (whole != null && fraction != null) return round1(whole + fraction);
  }

  return parseNumberToken(normalized);
}

function parseServings(value) {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const servings = parseServings(entry);
      if (servings) return servings;
    }
    return 1;
  }
  if (typeof value === "number" && value > 0) return Math.round(value);

  const text = String(value || "").trim();
  if (!text) return 1;
  const match = text.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 1;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.max(1, Math.round(parsed)) : 1;
}

function parseNutritionField(value) {
  if (value == null) return null;
  if (typeof value === "number") return value;
  const match = String(value).match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function extractSiteNutrition(nutrition) {
  if (!nutrition || typeof nutrition !== "object") return null;

  const calories = parseNutritionField(nutrition.calories);
  const protein = parseNutritionField(nutrition.proteinContent || nutrition.protein);
  const carbs = parseNutritionField(nutrition.carbohydrateContent || nutrition.carbohydrates || nutrition.carbs);
  const fat = parseNutritionField(nutrition.fatContent || nutrition.fat);

  if (calories == null && protein == null && carbs == null && fat == null) return null;

  return {
    calories: roundCalories(calories || 0),
    protein: round1(protein || 0),
    carbs: round1(carbs || 0),
    fat: round1(fat || 0),
  };
}

function extractIngredientMarkup(html) {
  const ingredients = [];
  let match;

  while ((match = INGREDIENT_MARKUP_PATTERN.exec(html)) !== null) {
    const value = stripHtml(match[1] || match[2]);
    if (value) ingredients.push(value);
  }

  return Array.from(new Set(ingredients));
}

function isYouTubeUrl(url) {
  const host = String(url?.hostname || "").toLowerCase();
  return (
    host === "youtu.be" ||
    host.endsWith(".youtu.be") ||
    host === "youtube.com" ||
    host.endsWith(".youtube.com")
  );
}

function decodeJsonStringValue(value) {
  if (!value) return "";
  try {
    return JSON.parse(`"${value.replace(/"/g, '\\"')}"`);
  } catch (_error) {
    return decodeHtml(value)
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "")
      .replace(/\\u0026/gi, "&")
      .replace(/\\u003d/gi, "=")
      .replace(/\\u002f/gi, "/")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
}

function extractJsonStringField(html, fieldName) {
  const pattern = new RegExp(`"${fieldName}":"((?:\\\\.|[^"\\\\])*)"`, "i");
  const match = html.match(pattern);
  return match ? decodeJsonStringValue(match[1]) : "";
}

function splitDescriptionLines(description) {
  return String(description || "")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "")
    .split(/\r?\n/)
    .map(normalizeDescriptionLine)
    .filter(Boolean);
}

function normalizeDescriptionLine(line) {
  return decodeHtml(String(line || ""))
    .replace(/^[\s\-–—•*]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitInlineIngredients(line) {
  const cleaned = normalizeDescriptionLine(line);
  const withoutHeader = cleaned.replace(/^ingredients?\s*[:\-]\s*/i, "");
  if (!withoutHeader || /^ingredients?$/i.test(withoutHeader)) {
    return [];
  }
  const parts = withoutHeader
    .split(/\s*,\s*/)
    .map((item) => normalizeDescriptionLine(item))
    .filter(Boolean);

  if (parts.length >= 2) {
    return parts;
  }

  return [withoutHeader].filter(Boolean);
}

function isLikelyIngredientLine(line) {
  const cleaned = normalizeDescriptionLine(line);
  if (!cleaned || YOUTUBE_IGNORED_LINE_PATTERN.test(cleaned) || TIMESTAMP_PATTERN.test(cleaned)) {
    return false;
  }
  if (/https?:\/\//i.test(cleaned) || cleaned.length > 140) {
    return false;
  }
  if (YOUTUBE_STOP_PATTERN.test(cleaned)) {
    return false;
  }
  if (/^(?:\d+\s+)?(?:\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓½⅔¾⅕⅖⅗⅘⅙⅚⅜⅝⅞])\s+[a-z]/i.test(cleaned) && cleaned.length <= 90) {
    return true;
  }
  if (LIKELY_INGREDIENT_LINE_PATTERN.test(cleaned)) {
    return true;
  }
  return INGREDIENT_HINT_PATTERN.test(cleaned) && cleaned.length <= 90;
}

function extractServingsFromText(...values) {
  for (const value of values) {
    const text = String(value || "");
    const match = text.match(
      /\b(?:serves?|yield|yields|makes?|portion(?:s)?|serving(?:s)?)\s*[:\-]?\s*(\d+(?:\.\d+)?)\b/i
    ) || text.match(/\b(\d+(?:\.\d+)?)\s*(?:servings?|portions?)\b/i);

    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        return Math.max(1, Math.round(parsed));
      }
    }
  }

  return 1;
}

function extractIngredientsFromYouTubeDescription(description) {
  const lines = splitDescriptionLines(description);

  const collected = [];
  let inIngredientsSection = false;

  for (const line of lines) {
    if (/^ingredients?\b/i.test(line)) {
      inIngredientsSection = true;
      collected.push(...splitInlineIngredients(line));
      continue;
    }

    if (inIngredientsSection) {
      if (YOUTUBE_STOP_PATTERN.test(line) || YOUTUBE_IGNORED_LINE_PATTERN.test(line)) {
        if (collected.length >= 2) break;
        continue;
      }

      if (isLikelyIngredientLine(line)) {
        collected.push(...splitInlineIngredients(line));
        continue;
      }

      if (collected.length >= 2 && line.length < 40) {
        break;
      }
    }
  }

  if (collected.length >= 2) {
    return Array.from(new Set(collected));
  }

  const fallback = lines.filter(isLikelyIngredientLine).flatMap(splitInlineIngredients);
  return Array.from(new Set(fallback));
}

function isLikelyStepLine(line) {
  const cleaned = normalizeDescriptionLine(line);
  if (!cleaned || YOUTUBE_IGNORED_LINE_PATTERN.test(cleaned)) {
    return false;
  }
  if (/^ingredients?\b/i.test(cleaned) || /^serves?\b/i.test(cleaned)) {
    return false;
  }
  if (cleaned.length < 12 || cleaned.length > 220) {
    return false;
  }
  return (
    /^\d+[.)\-:]\s*/.test(cleaned) ||
    /^(mix|add|cook|heat|fry|saute|stir|boil|bake|serve|combine|marinate|garnish|preheat|roast|air fry|airfry|deep fry|shallow fry|blend|whisk|pour|toss)\b/i.test(cleaned)
  );
}

function extractStepsFromYouTubeDescription(description) {
  const lines = splitDescriptionLines(description);
  const steps = [];
  let inStepsSection = false;

  for (const line of lines) {
    if (/^(method|steps?|instructions?|procedure|preparation|directions?)\b/i.test(line)) {
      inStepsSection = true;
      continue;
    }

    if (inStepsSection) {
      if (YOUTUBE_IGNORED_LINE_PATTERN.test(line) || /^notes?\b/i.test(line)) {
        if (steps.length) break;
        continue;
      }

      if (isLikelyStepLine(line)) {
        steps.push(line.replace(/^\d+[.)\-:]\s*/, ""));
        continue;
      }

      if (steps.length >= 2 && line.length < 20) {
        break;
      }
    }
  }

  if (steps.length >= 2) {
    return Array.from(new Set(steps)).slice(0, 8);
  }

  return Array.from(
    new Set(
      lines
        .filter(isLikelyStepLine)
        .map((line) => line.replace(/^\d+[.)\-:]\s*/, ""))
    )
  ).slice(0, 8);
}

function buildYouTubeRecipeSummary(html, url) {
  const title =
    extractMetaContent(html, "og:title") ||
    extractMetaContent(html, "twitter:title") ||
    extractJsonStringField(html, "title");
  const description =
    extractJsonStringField(html, "shortDescription") ||
    extractMetaContent(html, "description") ||
    extractMetaContent(html, "og:description") ||
    "";
  const ingredients = extractIngredientsFromYouTubeDescription(description);
  const steps = extractStepsFromYouTubeDescription(description);

  if (!title || !ingredients.length) {
    throw new AppError(
      "This YouTube video does not expose a clear ingredient list yet. Try a video whose description includes ingredients and servings.",
      422
    );
  }

  return {
    title: stripHtml(title.replace(/\s*-\s*YouTube$/i, "")),
    description: stripHtml(description),
    image: extractMetaContent(html, "og:image"),
    ingredients,
    steps,
    servings: extractServingsFromText(description, title),
    siteNutrition: null,
    sourceUrl: url.toString(),
    sourceHost: url.hostname.replace(/^www\./i, ""),
    sourceKind: "youtube-video",
    notes: [
      "Imported from YouTube description text. Best results happen when the creator lists ingredients and servings clearly in the description.",
    ],
  };
}

function buildRecipeSummary(html, url) {
  const recipeNodes = [];
  let match;

  while ((match = JSON_LD_PATTERN.exec(html)) !== null) {
    const parsed = parseEmbeddedJson(match[1]);
    if (!parsed) continue;
    flattenRecipeNodes(parsed, recipeNodes);
  }

  const recipeNode = pickBestRecipeNode(recipeNodes);
  const title =
    recipeNode?.name ||
    extractMetaContent(html, "og:title") ||
    extractMetaContent(html, "twitter:title");
  const ingredients = Array.isArray(recipeNode?.recipeIngredient)
    ? recipeNode.recipeIngredient.map((item) => stripHtml(item)).filter(Boolean)
    : extractIngredientMarkup(html);

  if (title && ingredients.length) {
    return {
      title: stripHtml(title),
      description:
        stripHtml(recipeNode?.description) ||
        extractMetaContent(html, "description") ||
        extractMetaContent(html, "og:description") ||
        "",
      image:
        extractImageUrl(recipeNode?.image) || extractMetaContent(html, "og:image"),
      ingredients,
      steps: [],
      servings: parseServings(recipeNode?.recipeYield),
      siteNutrition: extractSiteNutrition(recipeNode?.nutrition),
      sourceUrl: url.toString(),
      sourceHost: url.hostname.replace(/^www\./i, ""),
      sourceKind: "recipe-page",
      notes: [],
    };
  }

  if (isYouTubeUrl(url)) {
    return buildYouTubeRecipeSummary(html, url);
  }

  if (!title || !ingredients.length) {
    throw new AppError(
      "Couldn't read a recipe from that URL. Try a page with structured recipe ingredients.",
      422
    );
  }
}

function assertAllowedUrl(inputUrl) {
  let parsed;
  try {
    parsed = new URL(String(inputUrl || "").trim());
  } catch (_error) {
    throw new AppError("Please enter a valid recipe URL.", 422);
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new AppError("Only http and https recipe URLs are supported.", 422);
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "::1" ||
    host.endsWith(".local") ||
    PRIVATE_IPV4_PATTERN.test(host)
  ) {
    throw new AppError("Local or private network recipe URLs are not allowed.", 403);
  }

  return parsed;
}

async function fetchRecipeHtml(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; NutriTrackRecipeImporter/1.0; +https://nutritrack.app)",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en-US,en;q=0.9",
      },
    });

    if (!response.ok) {
      throw new AppError(
        `Recipe page could not be fetched (${response.status}).`,
        response.status >= 500 ? 502 : 422
      );
    }

    const html = await response.text();
    return html.slice(0, 2_000_000);
  } catch (error) {
    if (error.name === "AbortError") {
      throw new AppError("Recipe site took too long to respond.", 504);
    }
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      "Recipe URL could not be reached from the backend importer.",
      502
    );
  } finally {
    clearTimeout(timeout);
  }
}

function buildCatalogEntry(food) {
  return {
    ...food,
    normalizedName: normalizeText(food.name),
    aliases: (food.aliases || []).map(normalizeText).filter(Boolean),
    tokens: tokenize(food.name),
  };
}

async function loadNutritionCatalog(userId = null) {
  const defaultFoodQuery = userId
    ? { $or: [{ isCustom: false }, { createdBy: userId }] }
    : { isCustom: false };

  const [foods, referenceFoods] = await Promise.all([
    FoodItem.find(defaultFoodQuery).lean(),
    FoodReferenceItem.find().lean(),
  ]);

  const mainFoods = foods.map((food) =>
    buildCatalogEntry({
      name: food.name,
      category: food.category,
      calories: Number(food.calories || 0),
      protein: Number(food.protein || 0),
      carbs: Number(food.carbs || 0),
      fat: Number(food.fat || 0),
      servingSize: Number(food.servingSize || 100),
      servingUnit: food.servingUnit || "g",
      emoji: food.emoji || "🍽️",
      source: food.isCustom ? "custom-food" : "food-db",
    })
  );

  const mongoReferenceFoods = referenceFoods.map((food) => {
    const estimated = estimateReferenceNutrition(food);
    return buildCatalogEntry({
      name: food.name,
      aliases: [food.normalizedName],
      category: food.category,
      calories: Number(food.calories || 0),
      protein: Number(estimated.protein || 0),
      carbs: Number(estimated.carbs || 0),
      fat: Number(estimated.fat || 0),
      servingSize: Number(food.servingSize || 100),
      servingUnit: food.servingUnit || "g",
      emoji: food.emoji || "🍽️",
      source: "reference-db",
      macrosEstimated: true,
    });
  });

  const pantryFoods = PANTRY_FALLBACKS.map((food) => buildCatalogEntry(food));

  return [...mainFoods, ...mongoReferenceFoods, ...pantryFoods];
}

function normalizeIngredientName(value) {
  return decodeHtml(String(value || ""))
    .replace(/\([^)]*\)/g, " ")
    .replace(DESCRIPTOR_PATTERN, " ")
    .replace(/\b(of|and|or)\b/gi, " ")
    .replace(/[,+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findUnit(value) {
  const normalized = String(value || "").trim().toLowerCase();

  for (const unit of UNIT_DEFINITIONS) {
    for (const alias of unit.aliases) {
      if (
        normalized === alias ||
        normalized.startsWith(`${alias} `) ||
        normalized.startsWith(`${alias},`)
      ) {
        return unit;
      }
    }
  }

  return null;
}

function parseMeasuredAmount(value) {
  const text = decodeHtml(String(value || "")).trim();
  if (!text) return null;

  const quantityMatch = text.match(
    /^((?:\d+\s+)?(?:\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓½⅔¾⅕⅖⅗⅘⅙⅚⅜⅝⅞]))/i
  );
  if (!quantityMatch) return null;

  const quantity = parseQuantityExpression(quantityMatch[1]);
  if (!Number.isFinite(quantity)) return null;

  const rest = text.slice(quantityMatch[0].length).trim().toLowerCase();
  const unit = findUnit(rest);
  if (!unit) return null;

  return {
    quantity,
    unit: unit.canonical,
    unitDefinition: unit,
  };
}

function extractEmbeddedMeasure(text) {
  const match = text.match(
    /\(([^)]*?(\d+(?:\.\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+|[⅛¼⅓½⅔¾⅕⅖⅗⅘⅙⅚⅜⅝⅞])\s*(grams?|gram|g|kilograms?|kg|ounces?|ounce|oz|pounds?|pound|lbs?|lb|milliliters?|milliliter|ml|liters?|liter|l|cups?|tablespoons?|tbsp|teaspoons?|tsp)[^)]*)\)/i
  );
  return match ? parseMeasuredAmount(match[1]) : null;
}

function parseIngredientLine(rawIngredient) {
  const original = stripHtml(rawIngredient);
  const normalizedOriginal = decodeHtml(original)
    .replace(/–|—/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  const embeddedMeasure = extractEmbeddedMeasure(normalizedOriginal);
  let working = normalizedOriginal.replace(/\([^)]*\)/g, " ").trim();
  let quantity = null;
  let unit = null;
  let unitDefinition = null;

  const quantityMatch = working.match(
    /^((?:\d+\s+)?(?:\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓½⅔¾⅕⅖⅗⅘⅙⅚⅜⅝⅞])(?:\s*(?:-|to)\s*(?:\d+\s+)?(?:\d+\/\d+|\d+(?:\.\d+)?|[⅛¼⅓½⅔¾⅕⅖⅗⅘⅙⅚⅜⅝⅞]))?)/i
  );

  if (quantityMatch) {
    quantity = parseQuantityExpression(quantityMatch[1]);
    working = working.slice(quantityMatch[0].length).trim();
  }

  const matchedUnit = findUnit(working);
  if (matchedUnit) {
    unit = matchedUnit.canonical;
    unitDefinition = matchedUnit;
    const matchedAlias = matchedUnit.aliases.find(
      (alias) =>
        working.toLowerCase() === alias ||
        working.toLowerCase().startsWith(`${alias} `) ||
        working.toLowerCase().startsWith(`${alias},`)
    );
    if (matchedAlias) {
      working = working.slice(matchedAlias.length).trim().replace(/^,/, "").trim();
    }
  }

  return {
    original,
    quantity,
    unit,
    unitDefinition,
    embeddedMeasure,
    cleanedName: normalizeIngredientName(working),
  };
}

function buildIngredientCandidates(parsedIngredient) {
  const cleaned = parsedIngredient.cleanedName || parsedIngredient.original;
  const base = normalizeText(cleaned);
  const candidates = new Set([base]);

  if (base.includes(" oil")) candidates.add("olive oil");
  if (
    base.includes(" yoghurt") ||
    base.includes(" yogurt") ||
    base.includes(" curd") ||
    base.includes(" dahi")
  ) {
    candidates.add("whole cow milk yoghurt");
    candidates.add("greek yogurt");
  }
  if (base.includes(" tomatoes")) candidates.add("tomato");
  if (
    base.includes(" peppers") ||
    base.includes(" bell pepper") ||
    base.includes(" capsicum")
  ) {
    candidates.add("red peppers");
  }
  if (
    base.includes(" spring onion") ||
    base.includes(" green onion") ||
    base.includes(" scallion")
  ) {
    candidates.add("onion");
  }
  if (base.includes(" ground beef") || base.includes(" minced beef")) {
    candidates.add("beef minced");
  }
  if (base.includes(" chickpeas")) candidates.add("chick peas");
  if (base.includes(" lentils")) candidates.add("peas lentils");
  if (
    base.includes(" plain flour") ||
    base.includes(" all purpose flour") ||
    base.includes(" maida")
  ) {
    candidates.add("all purpose flour");
  }

  return Array.from(candidates).filter(Boolean);
}

function scoreFoodMatch(candidate, food) {
  if (!candidate) return 0;
  const exactAliasMatch = food.aliases.includes(candidate);
  if (candidate === food.normalizedName || exactAliasMatch) {
    return 150;
  }

  let score = 0;
  if (food.normalizedName.includes(candidate) || candidate.includes(food.normalizedName)) {
    score += 70;
  }

  const candidateTokens = tokenize(candidate);
  if (!candidateTokens.length) return score;

  const overlap = candidateTokens.filter((token) => food.tokens.includes(token)).length;
  if (!overlap) return score;

  score += overlap * 18;
  score += Math.round(
    (overlap / Math.max(candidateTokens.length, food.tokens.length)) * 35
  );

  if (food.tokens[0] === candidateTokens[0]) {
    score += 8;
  }

  return score;
}

function findBestFoodMatch(parsedIngredient, catalog) {
  const candidates = buildIngredientCandidates(parsedIngredient);
  let bestMatch = null;

  for (const food of catalog) {
    let bestScoreForFood = 0;
    candidates.forEach((candidate) => {
      bestScoreForFood = Math.max(bestScoreForFood, scoreFoodMatch(candidate, food));
    });

    if (!bestMatch || bestScoreForFood > bestMatch.score) {
      bestMatch = { food, score: bestScoreForFood };
    }
  }

  if (!bestMatch || bestMatch.score < 22) {
    return null;
  }

  return bestMatch;
}

function estimateDensity(food) {
  const searchable = `${food.normalizedName} ${normalizeText(food.category)}`;
  if (/oil|ghee|butter/.test(searchable)) return 0.92;
  if (/honey|molasses|syrup|peanut butter/.test(searchable)) return 1.2;
  if (/flour|oats|bran/.test(searchable)) return 0.55;
  if (/rice|quinoa|millet|barley|wheat|grains|pulses|beans|lentils/.test(searchable)) return 0.8;
  if (/milk|yoghurt|yogurt|juice|sauce|condiment|cream/.test(searchable)) return 1.03;
  if (/lettuce|spinach|kale|cabbage/.test(searchable)) return 0.3;
  return 1;
}

function inferPieceWeight(parsedIngredient, matchedFood) {
  const searchable = normalizeText(parsedIngredient.cleanedName || parsedIngredient.original);
  if (searchable.includes("egg")) return 50;
  if (searchable.includes("garlic")) return 5;
  if (searchable.includes("onion")) return 110;
  if (searchable.includes("tomato")) return 120;
  if (searchable.includes("potato")) return 170;
  if (searchable.includes("banana")) return 118;
  if (searchable.includes("apple")) return 182;
  if (searchable.includes("lemon") || searchable.includes("lime")) return 67;
  if (searchable.includes("carrot")) return 60;
  if (searchable.includes("cucumber")) return 200;
  return Number(matchedFood?.servingSize || 100);
}

function convertAmountToServingUnit(parsedIngredient, matchedFood) {
  const targetUnit = matchedFood.servingUnit || "g";
  const density = estimateDensity(matchedFood);
  const notes = [];
  let amount = null;
  let originalUnit = parsedIngredient.unit;

  if (parsedIngredient.embeddedMeasure) {
    const embedded = parsedIngredient.embeddedMeasure;
    amount =
      embedded.quantity *
      (Number.isFinite(parsedIngredient.quantity) ? parsedIngredient.quantity : 1);
    originalUnit = embedded.unit;
  } else if (parsedIngredient.unitDefinition && Number.isFinite(parsedIngredient.quantity)) {
    amount = parsedIngredient.quantity;
  } else if (Number.isFinite(parsedIngredient.quantity)) {
    amount = parsedIngredient.quantity;
    originalUnit = "piece";
  }

  if (amount == null) {
    return {
      amountInServingUnit: Number(matchedFood.servingSize || 100),
      notes: ["No clear quantity found, so one standard serving was assumed."],
    };
  }

  const definition = UNIT_DEFINITIONS.find((unit) => unit.canonical === originalUnit);
  if (!definition) {
    return {
      amountInServingUnit: Number(matchedFood.servingSize || 100),
      notes: ["Ingredient unit was unclear, so one standard serving was assumed."],
    };
  }

  if (definition.kind === "weight") {
    const grams = amount * definition.factor;
    return {
      amountInServingUnit: targetUnit === "g" ? grams : grams / density,
      notes,
    };
  }

  if (definition.kind === "volume") {
    const milliliters = amount * definition.factor;
    return {
      amountInServingUnit: targetUnit === "ml" ? milliliters : milliliters * density,
      notes,
    };
  }

  const pieceWeight = definition.factor || inferPieceWeight(parsedIngredient, matchedFood);
  const grams = amount * pieceWeight;
  if (definition.canonical === "can" && !parsedIngredient.embeddedMeasure) {
    notes.push("Can size was estimated as a standard 400g can.");
  }

  return {
    amountInServingUnit: targetUnit === "g" ? grams : grams / density,
    notes,
  };
}

function calculateIngredientNutrition(matchedFood, amountInServingUnit) {
  const servingSize = Number(matchedFood.servingSize || 100) || 100;
  const ratio = amountInServingUnit / servingSize;

  return {
    calories: roundCalories(matchedFood.calories * ratio),
    protein: round1(matchedFood.protein * ratio),
    carbs: round1(matchedFood.carbs * ratio),
    fat: round1(matchedFood.fat * ratio),
  };
}

function summarizeConfidence(score) {
  if (score >= 120) return "high";
  if (score >= 65) return "medium";
  return "low";
}

function buildIngredientResult(parsedIngredient, catalog) {
  const bestMatch = findBestFoodMatch(parsedIngredient, catalog);

  if (!bestMatch) {
    return {
      text: parsedIngredient.original,
      parsedName: parsedIngredient.cleanedName || parsedIngredient.original,
      quantity: parsedIngredient.quantity,
      unit: parsedIngredient.unit,
      matched: false,
      confidence: "unmatched",
      estimatedAmount: null,
      estimatedUnit: null,
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      matchedFood: null,
      notes: ["No close food match was found in NutriTrack's nutrition catalog."],
    };
  }

  const { food, score } = bestMatch;
  const amount = convertAmountToServingUnit(parsedIngredient, food);
  const nutrition = calculateIngredientNutrition(food, amount.amountInServingUnit);

  return {
    text: parsedIngredient.original,
    parsedName: parsedIngredient.cleanedName || parsedIngredient.original,
    quantity: parsedIngredient.quantity,
    unit: parsedIngredient.unit,
    matched: true,
    confidence: summarizeConfidence(score),
    estimatedAmount: round1(amount.amountInServingUnit),
    estimatedUnit: food.servingUnit,
    calories: nutrition.calories,
    protein: nutrition.protein,
    carbs: nutrition.carbs,
    fat: nutrition.fat,
    matchedFood: {
      name: food.name,
      category: food.category,
      source: food.source,
      servingSize: food.servingSize,
      servingUnit: food.servingUnit,
      macrosEstimated: Boolean(food.macrosEstimated),
    },
    notes: amount.notes,
  };
}

function sumNutrition(items) {
  return items.reduce(
    (totals, item) => ({
      calories: totals.calories + Number(item.calories || 0),
      protein: totals.protein + Number(item.protein || 0),
      carbs: totals.carbs + Number(item.carbs || 0),
      fat: totals.fat + Number(item.fat || 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

function chooseRecipeNutrition({ ingredientNutrition, siteNutrition, servings, matchedCount, totalCount }) {
  const coverageRatio = totalCount ? matchedCount / totalCount : 0;
  const ingredientPerServing = {
    calories: roundCalories(ingredientNutrition.calories / servings),
    protein: round1(ingredientNutrition.protein / servings),
    carbs: round1(ingredientNutrition.carbs / servings),
    fat: round1(ingredientNutrition.fat / servings),
  };

  if (coverageRatio >= 0.55 || !siteNutrition) {
    return {
      source: "estimated_from_recipe_ingredients",
      perServing: ingredientPerServing,
      notes: ["Per-serving macros were estimated from the scraped ingredient list."],
    };
  }

  return {
    source: "recipe_site_nutrition_fallback",
    perServing: {
      calories: roundCalories(siteNutrition.calories),
      protein: round1(siteNutrition.protein),
      carbs: round1(siteNutrition.carbs),
      fat: round1(siteNutrition.fat),
    },
    notes: ["Ingredient matching coverage was low, so the site's own nutrition block was used as a fallback."],
  };
}

function chooseRecipeEmoji(title) {
  const normalized = normalizeText(title);
  if (/salad|bowl/.test(normalized)) return "🥗";
  if (/soup|broth/.test(normalized)) return "🍲";
  if (/cake|cookie|brownie|dessert/.test(normalized)) return "🍰";
  if (/pasta|noodle|lasagna/.test(normalized)) return "🍝";
  if (/sandwich|burger|wrap/.test(normalized)) return "🥪";
  if (/curry|masala|stew/.test(normalized)) return "🍛";
  if (/smoothie|shake/.test(normalized)) return "🥤";
  return "🍲";
}

async function importRecipeFromWebsite({ url, userId = null, servingsOverride = null }) {
  const validatedUrl = assertAllowedUrl(url);
  const html = await fetchRecipeHtml(validatedUrl);
  const recipe = buildRecipeSummary(html, validatedUrl);
  const catalog = await loadNutritionCatalog(userId);

  const servings = Number(servingsOverride) > 0 ? Number(servingsOverride) : recipe.servings;
  const ingredientResults = recipe.ingredients
    .map(parseIngredientLine)
    .map((ingredient) => buildIngredientResult(ingredient, catalog));
  const matchedIngredients = ingredientResults.filter((ingredient) => ingredient.matched);
  const unmatchedIngredients = ingredientResults.filter((ingredient) => !ingredient.matched);
  const totalIngredientNutrition = sumNutrition(matchedIngredients);
  const finalNutrition = chooseRecipeNutrition({
    ingredientNutrition: totalIngredientNutrition,
    siteNutrition: recipe.siteNutrition,
    servings,
    matchedCount: matchedIngredients.length,
    totalCount: ingredientResults.length,
  });
  const importedAt = new Date().toISOString();
  const recipeId = `recipe-${crypto.createHash("sha1").update(`${recipe.sourceUrl}|${recipe.title}`).digest("hex").slice(0, 12)}`;
  const coverage = {
    matched: matchedIngredients.length,
    total: ingredientResults.length,
    percent: ingredientResults.length ? Math.round((matchedIngredients.length / ingredientResults.length) * 100) : 0,
  };
  const notes = [
    ...(recipe.notes || []),
    ...finalNutrition.notes,
    unmatchedIngredients.length
      ? `${unmatchedIngredients.length} ingredient(s) could not be matched exactly and were excluded from the total.`
      : "All scraped ingredients were matched to NutriTrack nutrition data.",
  ];

  return {
    recipe: {
      id: recipeId,
      title: recipe.title,
      description: recipe.description,
      sourceUrl: recipe.sourceUrl,
      sourceHost: recipe.sourceHost,
      image: recipe.image,
      servings,
      ingredientCoverage: coverage,
      ingredients: ingredientResults,
      steps: Array.isArray(recipe.steps) ? recipe.steps : [],
      unmatchedIngredients: unmatchedIngredients.map((ingredient) => ingredient.text),
      totals: {
        calories: roundCalories(totalIngredientNutrition.calories),
        protein: round1(totalIngredientNutrition.protein),
        carbs: round1(totalIngredientNutrition.carbs),
        fat: round1(totalIngredientNutrition.fat),
      },
      perServing: finalNutrition.perServing,
      siteNutrition: recipe.siteNutrition,
      nutritionSource: finalNutrition.source,
      sourceKind: recipe.sourceKind || "recipe-page",
      notes,
      importedAt,
    },
    food: {
      id: recipeId,
      name: recipe.title,
      emoji: chooseRecipeEmoji(recipe.title),
      calories: finalNutrition.perServing.calories,
      protein: finalNutrition.perServing.protein,
      carbs: finalNutrition.perServing.carbs,
      fat: finalNutrition.perServing.fat,
      servingSize: 1,
      servingUnit: "serving",
      category: "Imported Recipes",
      hasCompleteMacros: true,
      macrosEstimated: true,
      macroSource: finalNutrition.source,
      nutritionCompleteness: finalNutrition.source === "recipe_site_nutrition_fallback" ? "site_recipe_nutrition" : "estimated_recipe_macros",
      source: "recipe-importer",
      description: recipe.description,
      sourceUrl: recipe.sourceUrl,
      sourceHost: recipe.sourceHost,
      sourceKind: recipe.sourceKind || "recipe-page",
      image: recipe.image,
      recipeServings: servings,
      ingredientCoverage: coverage,
      recipeIngredients: ingredientResults,
      recipeSteps: Array.isArray(recipe.steps) ? recipe.steps : [],
      unmatchedIngredients: unmatchedIngredients.map((ingredient) => ingredient.text),
      notes,
      importedAt,
    },
  };
}

module.exports = {
  importRecipeFromWebsite,
};
