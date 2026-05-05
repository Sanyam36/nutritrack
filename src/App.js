import { useState, useEffect, useContext, createContext, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Home, Search, Utensils, User, Sun, Moon, Plus, X, Trash2, Camera,
  Flame, Droplets, Zap, Activity, TrendingUp, LogOut, ChevronRight,
  ChevronDown, Loader2, Eye, EyeOff, Brain, Check, Calendar, Target,
  Award, Star, ArrowUp, ArrowDown, Info, Weight, BarChart2, Menu, Leaf,
  Sparkles, Clock, Apple, Heart, RefreshCw, Upload, Bell, Dumbbell, Timer, Repeat,
  MessageCircle, Mic, MicOff, Send, Bot
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend
} from "recharts";

const DEFAULT_USER = {
  name:"Alex Johnson",
  email:"alex@nutritrack.app",
  age:28,
  weight:75,
  height:178,
  gender:"male",
  activityLevel:"moderate",
  goal:"maintain",
  avatarId:"nova",
};

// ─────────────────────────────────────────────
// UTILS & CALCULATIONS
// ─────────────────────────────────────────────
function calculateBMR(u) {
  const base = u.gender === "male"
    ? 10 * u.weight + 6.25 * u.height - 5 * u.age + 5
    : 10 * u.weight + 6.25 * u.height - 5 * u.age - 161;
  const mult = { sedentary:1.2, light:1.375, moderate:1.55, active:1.725, veryActive:1.9 };
  const tdee = base * (mult[u.activityLevel] || 1.55);
  const adj = u.goal === "lose" ? -500 : u.goal === "gain" ? 300 : 0;
  return Math.round(tdee + adj);
}

function mapServerUserToAppUser(serverUser = {}) {
  return {
    ...DEFAULT_USER,
    ...serverUser,
    age: Number(serverUser.age ?? DEFAULT_USER.age),
    weight: Number(serverUser.weight ?? DEFAULT_USER.weight),
    height: Number(serverUser.height ?? DEFAULT_USER.height),
    calorieGoal: Number(serverUser.calorieGoal || 0) || undefined,
    avatarId: serverUser.avatarId || DEFAULT_USER.avatarId,
  };
}

// Shared API/session helpers
function getDefaultApiBaseUrl() {
  if (typeof window === "undefined") {
    return "";
  }

  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    return "http://localhost:5000";
  }

  return window.location.origin;
}

const API_BASE_URL = (process.env.REACT_APP_API_URL || getDefaultApiBaseUrl()).replace(/\/+$/,"");
const SESSION_STORAGE_KEYS = {
  accessToken: "nt_access_token",
  refreshToken: "nt_refresh_token",
  user: "nt_auth_user",
};
const AI_SCAN_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const AI_SCAN_MAX_DIMENSION = 1280;
const AI_SCAN_JPEG_QUALITY = 0.86;
const SCAN_ALIAS_GROUPS = [
  ["roti", "chapati", "chapathi", "phulka"],
  ["dal", "lentil", "lentils"],
  ["chole", "chhole", "chickpea", "chickpeas"],
  ["rajma", "kidney", "beans"],
  ["curd", "dahi", "yogurt", "yoghurt"],
  ["chai", "tea"],
  ["paneer", "cottage", "cheese"],
  ["omelette", "omelet", "egg"],
  ["poha", "flattened", "rice"],
  ["idli", "idly"],
  ["dosa", "dosai"],
  ["lassi", "yogurt", "drink"],
  ["chaas", "buttermilk"],
  ["fries", "french", "potato"],
  ["coffee", "beverage"],
];

function safeStorageGet(key) {
  if (typeof window === "undefined") {
    return "";
  }

  try {
    return window.localStorage.getItem(key) || "";
  } catch (_error) {
    return "";
  }
}

function safeStorageSet(key, value) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch (_error) {
    // Ignore storage failures and keep the in-memory session alive.
  }
}

function safeStorageRemove(key) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(key);
  } catch (_error) {
    // Ignore storage failures on restrictive browsers.
  }
}

function getStoredSession() {
  const rawUser = safeStorageGet(SESSION_STORAGE_KEYS.user);
  let user = null;

  if (rawUser) {
    try {
      user = mapServerUserToAppUser(JSON.parse(rawUser));
    } catch (_error) {
      user = null;
    }
  }

  return {
    accessToken: safeStorageGet(SESSION_STORAGE_KEYS.accessToken),
    refreshToken: safeStorageGet(SESSION_STORAGE_KEYS.refreshToken),
    user,
  };
}

function storeSession({ accessToken = "", refreshToken = "", user = null } = {}) {
  safeStorageSet(SESSION_STORAGE_KEYS.accessToken, accessToken);
  safeStorageSet(SESSION_STORAGE_KEYS.refreshToken, refreshToken);

  if (user) {
    safeStorageSet(SESSION_STORAGE_KEYS.user, JSON.stringify(mapServerUserToAppUser(user)));
  } else {
    safeStorageRemove(SESSION_STORAGE_KEYS.user);
  }
}

function clearStoredSession() {
  safeStorageRemove(SESSION_STORAGE_KEYS.accessToken);
  safeStorageRemove(SESSION_STORAGE_KEYS.refreshToken);
  safeStorageRemove(SESSION_STORAGE_KEYS.user);
}

function buildApiUrl(path) {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  if (!path.startsWith("/")) {
    return `${API_BASE_URL}/${path}`;
  }

  return `${API_BASE_URL}${path}`;
}

async function readApiPayload(response) {
  const raw = await response.text();
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch (_error) {
    return { success: false, message: raw };
  }
}

async function refreshStoredSession() {
  const { refreshToken } = getStoredSession();
  if (!refreshToken) {
    return null;
  }

  const response = await fetch(buildApiUrl("/api/auth/refresh"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  const payload = await readApiPayload(response);

  if (!response.ok || !payload?.success) {
    clearStoredSession();
    return null;
  }

  const nextUser = mapServerUserToAppUser(payload.data?.user);
  storeSession({
    accessToken: payload.data?.tokens?.accessToken || "",
    refreshToken: payload.data?.tokens?.refreshToken || refreshToken,
    user: nextUser,
  });

  return {
    user: nextUser,
    tokens: payload.data?.tokens || {},
  };
}

async function requestApi(path, options = {}) {
  const {
    method = "GET",
    headers = {},
    body,
    auth = false,
    retryOnAuthError = true,
  } = options;

  const url = buildApiUrl(path);
  let requestHeaders = { ...headers };
  if (auth) {
    const { accessToken } = getStoredSession();
    if (accessToken) {
      requestHeaders.Authorization = `Bearer ${accessToken}`;
    }
  }

  let response = await fetch(url, { method, headers: requestHeaders, body });
  if (auth && response.status === 401 && retryOnAuthError) {
    const refreshedSession = await refreshStoredSession();
    if (refreshedSession?.tokens?.accessToken) {
      requestHeaders = {
        ...headers,
        Authorization: `Bearer ${refreshedSession.tokens.accessToken}`,
      };
      response = await fetch(url, { method, headers: requestHeaders, body });
    }
  }

  const payload = await readApiPayload(response);
  if (!response.ok || payload?.success === false) {
    const error = new Error(payload?.message || `Request failed (${response.status})`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

async function aiCall(messages, maxTokens = 1000) {
  const payload = await requestApi("/api/ai/messages", {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, maxTokens }),
  });

  return payload?.data?.text || "";
}

function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function inferTasteProfileFromMealName(mealName = "") {
  const text = String(mealName).toLowerCase();
  if (/(chilli|masala|spicy|schezwan|tandoori|manchurian)/.test(text)) return "spicy";
  if (/(halwa|kheer|sweet|dessert|chocolate|jalebi)/.test(text)) return "sweet";
  if (/(khichdi|boiled|plain|light)/.test(text)) return "neutral";
  return "savory";
}

const LOCAL_MEAL_TWINS = [
  { name:"Masala oats upma + egg bhurji", taste:"spicy", kcal:500, protein:27, fiber:8, prep:10, cost:"budget", skill:"beginner", sodium:540, satFat:5, micro:9, why:"Masaledar comfort profile with better fiber density and cleaner sodium than instant-style meals." },
  { name:"Poha + soya granules + peanuts", taste:"savory", kcal:470, protein:22, fiber:7, prep:10, cost:"budget", skill:"beginner", sodium:420, satFat:3, micro:8, why:"Classic desi taste with higher protein and better fullness for similar calories." },
  { name:"Veg dalia pulao + masala omelette", taste:"savory", kcal:510, protein:25, fiber:7, prep:12, cost:"budget", skill:"beginner", sodium:520, satFat:5, micro:8, why:"Pulao-like flavor while improving protein, fiber, and micronutrient density." },
  { name:"Moong chilla paneer roll", taste:"savory", kcal:490, protein:30, fiber:8, prep:15, cost:"mid", skill:"intermediate", sodium:460, satFat:6, micro:8, why:"Street-style roll feel with stronger protein and fiber quality." },
  { name:"Sprouts bhel + dahi + peanuts", taste:"spicy", kcal:430, protein:19, fiber:10, prep:8, cost:"budget", skill:"beginner", sodium:390, satFat:3, micro:9, why:"Chatpata bhel experience with better fiber and micronutrient punch." },
  { name:"Chicken tikka wheat wrap", taste:"spicy", kcal:560, protein:36, fiber:7, prep:15, cost:"mid", skill:"intermediate", sodium:650, satFat:6, micro:8, why:"Dhaba-style spicy wrap that upgrades protein quality and satiety." },
];

const SKILL_LEVEL_WEIGHT = { beginner: 1, intermediate: 2, advanced: 3 };

function buildLocalTwinSuggestion(payload) {
  const original = {
    name: payload.meal_name || "Logged meal",
    kcal: Math.round(Number(payload.estimated_kcal) || 0),
    protein: Number(payload.macros?.protein_g) || 0,
    fiber: Number(payload.macros?.fiber_g) || 0,
    sodium: Number(payload.macros?.sodium_mg) || 900,
    satFat: Number(payload.macros?.sat_fat_g) || 7,
    micro: 5,
    prep: Number(payload.prep_time_min) || 10,
    skill: payload.user_skill_level || "beginner",
    cost: payload.cost_tier || "budget",
    taste: payload.taste_profile || "savory",
  };

  const skillRank = SKILL_LEVEL_WEIGHT[original.skill] || 1;
  const strictList = LOCAL_MEAL_TWINS
    .filter((item) => item.cost === original.cost)
    .filter((item) => (SKILL_LEVEL_WEIGHT[item.skill] || 1) <= skillRank)
    .filter((item) => Math.abs(item.prep - original.prep) <= 5)
    .filter((item) => Math.abs(item.kcal - original.kcal) <= 100)
    .filter((item) => item.taste === original.taste || (original.taste === "savory" && item.taste === "spicy"))
    .filter((item) => {
      let improved = 0;
      if (item.protein > original.protein) improved += 1;
      if (item.fiber > original.fiber) improved += 1;
      if (item.micro > original.micro) improved += 1;
      if (item.satFat < original.satFat) improved += 1;
      return improved >= 2;
    })
    .slice(0, 2)
    .map((item) => ({
      name: item.name,
      kcal: item.kcal,
      protein_g: item.protein,
      fiber_g: item.fiber,
      prep_time_min: item.prep,
      delta_summary: `${item.protein - original.protein >= 0 ? "+" : ""}${round1(item.protein - original.protein)}g protein, ${item.fiber - original.fiber >= 0 ? "+" : ""}${round1(item.fiber - original.fiber)}g fiber, ${Math.round(item.sodium - original.sodium)}mg sodium, ${item.kcal - original.kcal >= 0 ? "+" : ""}${item.kcal - original.kcal} kcal`,
      why_better: item.why,
      taste_match_score: item.taste === original.taste ? 94 : 86,
    }));

  const relaxedList = LOCAL_MEAL_TWINS
    .filter((item) => Math.abs(item.prep - original.prep) <= 8)
    .filter((item) => Math.abs(item.kcal - original.kcal) <= 180)
    .filter((item) => (
      item.taste === original.taste
      || (
        ["savory", "spicy"].includes(item.taste)
        && ["savory", "spicy"].includes(original.taste)
      )
    ))
    .filter((item) => {
      let improved = 0;
      if (item.protein > original.protein) improved += 1;
      if (item.fiber > original.fiber) improved += 1;
      if (item.micro > original.micro) improved += 1;
      if (item.satFat < original.satFat) improved += 1;
      return improved >= 1;
    })
    .slice(0, 2)
    .map((item) => ({
      name: item.name,
      kcal: item.kcal,
      protein_g: item.protein,
      fiber_g: item.fiber,
      prep_time_min: item.prep,
      delta_summary: `${item.protein - original.protein >= 0 ? "+" : ""}${round1(item.protein - original.protein)}g protein, ${item.fiber - original.fiber >= 0 ? "+" : ""}${round1(item.fiber - original.fiber)}g fiber, ${Math.round(item.sodium - original.sodium)}mg sodium, ${item.kcal - original.kcal >= 0 ? "+" : ""}${item.kcal - original.kcal} kcal`,
      why_better: item.why,
      taste_match_score: item.taste === original.taste ? 92 : 84,
    }));

  const list = strictList.length ? strictList : relaxedList;

  return {
    original: {
      name: original.name,
      kcal: original.kcal,
      protein_g: original.protein,
    },
    twins: list,
  };
}

function inferCostTierFromMeal(items = [], user = {}) {
  if (["budget", "mid", "premium"].includes(user.costTier)) {
    return user.costTier;
  }

  const text = items.map((item) => String(item.name || "").toLowerCase()).join(" ");
  if (/(salmon|avocado|quinoa|almond|whey|blueberry|asparagus)/.test(text)) return "premium";
  if (/(chicken|paneer|tofu|egg|mutton|fish|cheese)/.test(text)) return "mid";
  return "budget";
}

function inferSkillLevelFromMeal(items = [], user = {}) {
  if (["beginner", "intermediate", "advanced"].includes(user.skillLevel)) {
    return user.skillLevel;
  }

  const itemCount = items.length;
  const text = items.map((item) => String(item.name || "").toLowerCase()).join(" ");

  if (itemCount >= 5 || /(biryani|thali|korma|stuffed|multi-grain)/.test(text)) return "advanced";
  if (itemCount >= 3 || /(wrap|curry|stir|pulao|fried rice|dosa|chilla)/.test(text)) return "intermediate";
  return "beginner";
}

const GUT_GARDEN_SPECIES = [
  { key:"oats", label:"Tall Fiber Grass", emoji:"🌾", bacteria:"Bifidobacterium", foods:["oat", "oats", "oatmeal"], moodLink:"Supports calm mood and gut lining", color:"#a3e635" },
  { key:"banana", label:"Tropical Banana Plant", emoji:"🍌", bacteria:"Lactobacillus", foods:["banana"], moodLink:"Linked with serotonin support", color:"#facc15" },
  { key:"lentils", label:"Lentil Bush", emoji:"🫘", bacteria:"Prevotella", foods:["dal", "lentil", "rajma", "chole", "beans"], moodLink:"Helps steady energy release", color:"#84cc16" },
  { key:"fermented", label:"Fermented Culture Bloom", emoji:"🥣", bacteria:"Lactobacillus cluster", foods:["curd", "dahi", "yogurt", "idli", "dosa", "pickle"], moodLink:"Supports gut-brain signaling", color:"#22d3ee" },
  { key:"greens", label:"Leafy Diversity Fern", emoji:"🥬", bacteria:"Butyrate producers", foods:["spinach", "palak", "broccoli", "cabbage", "salad"], moodLink:"May reduce inflammation load", color:"#34d399" },
  { key:"fruit", label:"Polyphenol Flower", emoji:"🍓", bacteria:"Akkermansia support", foods:["apple", "orange", "berry", "fruit", "anar"], moodLink:"Supports metabolic flexibility", color:"#fb7185" },
];

function buildGutGardenFromMeals(meals = {}, water = 0, history = []) {
  const allItems = Object.values(meals).flat();
  const names = allItems.map((item) => String(item.name || "").toLowerCase());
  const uniqueFoods = new Set(names).size;
  const totalCalories = allItems.reduce((sum, item) => sum + (Number(item.cal) || 0), 0);
  const totalProtein = allItems.reduce((sum, item) => sum + (Number(item.pro) || 0), 0);
  const totalCarbs = allItems.reduce((sum, item) => sum + (Number(item.carb) || 0), 0);
  const estimatedFiber = round1(Math.max(4, totalCarbs / 13));
  const processedHits = names.filter((name) => /(chips|fries|cola|soda|burger|pizza|instant|maggi|dessert|pastry)/.test(name)).length;
  const consistency = Math.min(100, Math.round((history.slice(-5).filter((day) => Math.abs((day.calories || 0) - (day.goal || 1)) / (day.goal || 1) < 0.2).length / 5) * 100));
  const hydrationBoost = Math.min(12, water * 1.4);
  const diversityScore = Math.max(0, Math.min(100, Math.round(uniqueFoods * 6 + estimatedFiber * 1.2 - processedHits * 7 + hydrationBoost)));
  const gutBalanceScore = Math.max(0, Math.min(100, Math.round(diversityScore * 0.55 + consistency * 0.25 + Math.min(20, totalProtein / 6) - processedHits * 3)));
  const moodIndex = Math.max(0, Math.min(100, Math.round(gutBalanceScore * 0.62 + Math.min(16, estimatedFiber) + Math.min(8, water) - processedHits * 4)));
  const energyIndex = Math.max(0, Math.min(100, Math.round(gutBalanceScore * 0.58 + Math.min(20, totalCalories / 110) + Math.min(12, totalProtein / 7) - processedHits * 3)));
  const stage = gutBalanceScore >= 86 ? "Blooming" : gutBalanceScore >= 70 ? "Thriving" : gutBalanceScore >= 50 ? "Growing" : "Seed";

  const species = GUT_GARDEN_SPECIES
    .map((plant) => {
      const hits = names.filter((name) => plant.foods.some((food) => name.includes(food))).length;
      const level = Math.max(0, Math.min(100, hits * 24 + Math.round(estimatedFiber * 1.2) - processedHits * 4));
      return {
        ...plant,
        hits,
        level,
      };
    })
    .filter((plant) => plant.level > 0)
    .sort((a, b) => b.level - a.level);

  const topBacteria = species.slice(0, 3).map((plant) => ({
    name: plant.bacteria,
    level: plant.level,
    hint: plant.moodLink,
  }));

  const streak = Math.max(0, Math.min(30, Math.round((history.length || 1) * 0.5 + uniqueFoods * 0.4 - processedHits)));
  const unlocks = [
    streak >= 7 ? "Glowing Tree Aura" : null,
    uniqueFoods >= 10 ? "Butterfly Swarm" : null,
    water >= 8 ? "Rain Bloom Effect" : null,
  ].filter(Boolean);

  const recommendations = [];
  if (estimatedFiber < 24) recommendations.push("Add 1 high-fiber food today: oats, chana, or guava.");
  if (uniqueFoods < 8) recommendations.push("Hit 8+ unique plant foods this week to unlock richer garden diversity.");
  if (processedHits > 0) recommendations.push("Processed food detected: swap one item with lentils + curd to reduce weed patches.");
  if (water < 7) recommendations.push("Hydration is low. 2 more glasses unlock rain recovery.");
  if (!recommendations.length) recommendations.push("Excellent gut momentum. Keep fermented foods and mixed fibers consistent for 7 days.");

  return {
    stage,
    uniqueFoods,
    totalCalories,
    estimatedFiber,
    diversityScore,
    gutBalanceScore,
    moodIndex,
    energyIndex,
    processedHits,
    species,
    topBacteria,
    streak,
    unlocks,
    recommendations,
  };
}

function sanitizeAiText(text = "") {
  return String(text)
    .replace(/```(?:json)?\s*/gi, "")
    .replace(/```/g, "")
    .replace(/[“”]/g, "\"")
    .replace(/[‘’]/g, "'")
    .trim();
}

function parseAiJsonObject(text) {
  const cleaned = sanitizeAiText(text);

  try {
    return JSON.parse(cleaned);
  } catch (_error) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
  }

  throw new Error("AI_SCAN_PARSE_FAILED");
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target?.result || "");
    reader.onerror = () => reject(new Error("SCAN_FILE_READ_FAILED"));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("SCAN_IMAGE_LOAD_FAILED"));
    image.src = src;
  });
}

async function optimizeImageForScan(file) {
  if (!file?.type?.startsWith("image/")) {
    throw new Error("SCAN_UNSUPPORTED_FILE");
  }

  if (file.size > AI_SCAN_MAX_UPLOAD_BYTES) {
    throw new Error("SCAN_FILE_TOO_LARGE");
  }

  const originalDataUrl = await readFileAsDataUrl(file);
  const image = await loadImageElement(originalDataUrl);
  const scale = Math.min(1, AI_SCAN_MAX_DIMENSION / Math.max(image.width || 1, image.height || 1));
  const width = Math.max(1, Math.round((image.width || 1) * scale));
  const height = Math.max(1, Math.round((image.height || 1) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("SCAN_CANVAS_UNAVAILABLE");
  }

  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", AI_SCAN_JPEG_QUALITY);
}

function normalizeScanUnit(unit, fallback = "g") {
  const value = String(unit || "").trim().toLowerCase();
  if (!value) return fallback;

  if (["g", "gram", "grams", "gm", "gms"].includes(value)) return "g";
  if (["ml", "millilitre", "millilitres", "milliliter", "milliliters"].includes(value)) return "ml";
  if (["piece", "pieces", "pc", "pcs"].includes(value)) return "piece";
  if (["bowl", "bowls", "katori"].includes(value)) return "bowl";
  if (["plate", "plates"].includes(value)) return "plate";
  if (["cup", "cups"].includes(value)) return "cup";
  if (["serving", "servings"].includes(value)) return "serving";

  return value;
}

function tokenizeFoodLookup(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      if (token.endsWith("ies")) return `${token.slice(0, -3)}y`;
      if (token.endsWith("s") && !token.endsWith("ss") && token.length > 4) {
        return token.slice(0, -1);
      }
      return token;
    });
}

function expandScanAliases(tokens) {
  const expanded = new Set(tokens);

  tokens.forEach((token) => {
    SCAN_ALIAS_GROUPS.forEach((group) => {
      if (group.includes(token)) {
        group.forEach((alias) => expanded.add(alias));
      }
    });
  });

  return Array.from(expanded);
}

function buildScanLookup(scan = {}) {
  const parts = [
    scan.name,
    scan.desc,
    ...(Array.isArray(scan.visibleItems) ? scan.visibleItems : []),
    ...(Array.isArray(scan.matchHints) ? scan.matchHints : []),
  ];
  const rawTokens = tokenizeFoodLookup(parts.filter(Boolean).join(" "));
  const tokens = expandScanAliases(rawTokens);

  return {
    text: rawTokens.join(" "),
    tokens,
  };
}

function findBestScanFoodMatch(scan, foods = []) {
  const lookup = buildScanLookup(scan);
  if (!lookup.tokens.length) return null;

  let bestMatch = null;

  foods.forEach((food) => {
    const normalized = normalizeFoodRecord(food);
    const nameText = tokenizeFoodLookup(normalized.name).join(" ");
    const foodTokens = expandScanAliases(tokenizeFoodLookup(`${normalized.name} ${normalized.cat}`));
    const overlap = foodTokens.filter((token) => lookup.tokens.includes(token));
    if (!overlap.length) return;

    let score = (overlap.length / Math.max(lookup.tokens.length, foodTokens.length, 1)) * 100;

    if (lookup.text && nameText === lookup.text) score += 70;
    if (lookup.text && (nameText.includes(lookup.text) || lookup.text.includes(nameText))) score += 35;
    if (lookup.tokens[0] && foodTokens[0] === lookup.tokens[0]) score += 12;

    const scanUnit = normalizeScanUnit(scan.unit, "");
    if (scanUnit && scanUnit === normalized.unit) score += 8;

    const scanCalories = toFoodNumber(scan.cal);
    if (scanCalories > 0 && normalized.cal > 0) {
      const ratio = Math.max(scanCalories, normalized.cal) / Math.max(1, Math.min(scanCalories, normalized.cal));
      if (ratio <= 1.25) score += 8;
      else if (ratio <= 1.75) score += 4;
    }

    if (!bestMatch || score > bestMatch.score) {
      bestMatch = {
        food: normalized,
        score: Math.round(score),
      };
    }
  });

  return bestMatch && bestMatch.score >= 28 ? bestMatch : null;
}

function buildAiScanFoodResult(scan, matched) {
  const matchedFood = matched?.food || null;
  const matchedUnit = matchedFood?.unit || "g";
  const normalizedUnit = normalizeScanUnit(scan.unit, matchedUnit);
  const serving = Math.max(1, toFoodNumber(scan.serving) || toFoodNumber(matchedFood?.srv) || 100);
  const aiCalories = Math.max(0, Math.round(toFoodNumber(scan.cal)));
  const aiConfidence = Math.max(0, Math.min(100, Math.round(toFoodNumber(scan.confidence) || 0)));
  const healthScore = Math.max(1, Math.min(10, Math.round(toFoodNumber(scan.score) || 6)));
  const description = String(scan.desc || "").trim();
  const visibleItems = Array.isArray(scan.visibleItems) ? scan.visibleItems.filter(Boolean).slice(0, 5) : [];

  if (!matchedFood) {
    return {
      ...normalizeFoodRecord(
        {
          name: scan.name || "Scanned food",
          cal: aiCalories,
          pro: toFoodNumber(scan.pro),
          carb: toFoodNumber(scan.carb),
          fat: toFoodNumber(scan.fat),
          srv: serving,
          unit: normalizedUnit,
          cat: "AI Scan",
          emoji: "🤖",
        },
        {
          id: `ai-scan-${Date.now()}`,
          source: "ai-scan",
          macrosEstimated: true,
          hasCompleteMacros: true,
          macroSource: "ai_scan_model_estimate",
          nutritionCompleteness: "estimated_ai_scan",
        }
      ),
      confidence: aiConfidence,
      score: healthScore,
      desc: description,
      description,
      visibleItems,
      scanMatchedFoodName: null,
      scanMatchScore: 0,
      scanServingBasis: "ai_estimate",
    };
  }

  let scale = 1;
  let servingBasis = "catalog_serving";
  const sameUnitFamily =
    normalizedUnit === matchedFood.unit ||
    ((normalizedUnit === "g" || normalizedUnit === "ml") &&
      (matchedFood.unit === "g" || matchedFood.unit === "ml"));

  if (sameUnitFamily && matchedFood.srv > 0) {
    scale = serving / matchedFood.srv;
    servingBasis = "matched_serving";
  } else if (aiCalories > 0 && matchedFood.cal > 0) {
    scale = aiCalories / matchedFood.cal;
    servingBasis = "matched_calories";
  }

  const groundedCalories = Math.max(1, Math.round(matchedFood.cal * scale));
  const groundedProtein = round1(matchedFood.pro * scale);
  const groundedCarbs = round1(matchedFood.carb * scale);
  const groundedFat = round1(matchedFood.fat * scale);

  return {
    ...normalizeFoodRecord(
      {
        ...matchedFood,
        name: matched.score >= 95 ? matchedFood.name : (scan.name || matchedFood.name),
        cal: groundedCalories,
        pro: groundedProtein,
        carb: groundedCarbs,
        fat: groundedFat,
        srv: serving,
        unit: normalizedUnit,
      },
      {
        id: `ai-scan-${Date.now()}`,
        source: "ai-scan",
        macrosEstimated: true,
        hasCompleteMacros: true,
        macroSource: "ai_scan_matched_to_catalog",
        nutritionCompleteness: "estimated_ai_scan",
      }
    ),
    confidence: aiConfidence,
    score: healthScore,
    desc: description || `Matched with ${matchedFood.name} from your nutrition database.`,
    description: description || `Matched with ${matchedFood.name} from your nutrition database.`,
    visibleItems,
    scanMatchedFoodName: matchedFood.name,
    scanMatchScore: matched.score,
    scanServingBasis: servingBasis,
    scanDatabaseCategory: matchedFood.cat,
  };
}

function toFoodNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeFoodRecord(food, overrides = {}) {
  return {
    id: overrides.id ?? food.id ?? `${food.name}-${food.cat || food.category || "food"}`,
    name: overrides.name ?? food.name ?? "Unknown Food",
    emoji: overrides.emoji ?? food.emoji ?? "🍽️",
    cal: overrides.cal ?? toFoodNumber(food.cal ?? food.calories),
    pro: overrides.pro ?? toFoodNumber(food.pro ?? food.protein),
    carb: overrides.carb ?? toFoodNumber(food.carb ?? food.carbs),
    fat: overrides.fat ?? toFoodNumber(food.fat),
    srv: overrides.srv ?? (toFoodNumber(food.srv ?? food.servingSize) || 100),
    unit: overrides.unit ?? food.unit ?? food.servingUnit ?? "g",
    cat: overrides.cat ?? food.cat ?? food.category ?? "Other",
    hasCompleteMacros: overrides.hasCompleteMacros ?? food.hasCompleteMacros ?? true,
    macrosEstimated: overrides.macrosEstimated ?? food.macrosEstimated ?? false,
    macroSource: overrides.macroSource ?? food.macroSource ?? null,
    nutritionCompleteness: overrides.nutritionCompleteness ?? food.nutritionCompleteness ?? "complete",
    source: overrides.source ?? food.source ?? "local-default",
  };
}

function mergeFoodCatalogs(...catalogs) {
  const merged = [];
  const seen = new Set();

  catalogs.flat().forEach((food) => {
    if (!food || !food.name) return;
    const normalized = normalizeFoodRecord(food);
    const key = `${normalized.name.toLowerCase()}|${normalized.unit}|${normalized.cat.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(normalized);
  });

  return merged;
}

function mapReferenceFoodToAppFood(food) {
  return normalizeFoodRecord(food, {
    id: food.id,
    name: food.name,
    emoji: food.emoji,
    cal: food.calories,
    pro: food.protein,
    carb: food.carbs,
    fat: food.fat,
    srv: food.servingSize,
    unit: food.servingUnit,
    cat: food.category,
    hasCompleteMacros: food.hasCompleteMacros,
    macrosEstimated: food.macrosEstimated,
    macroSource: food.macroSource,
    nutritionCompleteness: food.nutritionCompleteness,
    source: food.source || "reference-db",
  });
}

function isRecipeImportFood(food) {
  return food?.source === "recipe-importer";
}

function mapImportedRecipeToAppFood(food) {
  const normalized = normalizeFoodRecord(food, {
    id: food.id,
    name: food.name,
    emoji: food.emoji || "🍲",
    cal: food.calories ?? food.cal,
    pro: food.protein ?? food.pro,
    carb: food.carbs ?? food.carb,
    fat: food.fat,
    srv: food.servingSize ?? food.srv ?? 1,
    unit: food.servingUnit ?? food.unit ?? "serving",
    cat: food.category ?? food.cat ?? "Imported Recipes",
    hasCompleteMacros: true,
    macrosEstimated: true,
    macroSource: food.macroSource || "estimated_from_recipe_ingredients",
    nutritionCompleteness:
      food.nutritionCompleteness || "estimated_recipe_macros",
    source: "recipe-importer",
  });

  return {
    ...normalized,
    description: food.description || "",
    sourceUrl: food.sourceUrl || "",
    sourceHost: food.sourceHost || "",
    sourceKind: food.sourceKind || "recipe-page",
    image: food.image || "",
    recipeServings: food.recipeServings || food.servings || 1,
    ingredientCoverage: food.ingredientCoverage || null,
    recipeIngredients: Array.isArray(food.recipeIngredients)
      ? food.recipeIngredients
      : [],
    recipeSteps: Array.isArray(food.recipeSteps) ? food.recipeSteps : [],
    unmatchedIngredients: Array.isArray(food.unmatchedIngredients)
      ? food.unmatchedIngredients
      : [],
    notes: Array.isArray(food.notes) ? food.notes : [],
    importedAt: food.importedAt || null,
  };
}

// ─────────────────────────────────────────────
// MOCK DATA
// ─────────────────────────────────────────────
const FOODS = [
  // ── Non-Veg Proteins ──
  { id:1,  name:"Chicken Breast",      cal:165, pro:31,  carb:0,    fat:3.6,  srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🍗" },
  { id:2,  name:"Chicken Thigh",       cal:209, pro:26,  carb:0,    fat:11,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🍗" },
  { id:3,  name:"Salmon",              cal:208, pro:20,  carb:0,    fat:13,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🐟" },
  { id:4,  name:"Tuna (Canned)",       cal:116, pro:25,  carb:0,    fat:1,    srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🐠" },
  { id:5,  name:"Ground Beef (Lean)",  cal:215, pro:26,  carb:0,    fat:12,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🥩" },
  { id:6,  name:"Mutton / Lamb",       cal:258, pro:25,  carb:0,    fat:17,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🥩" },
  { id:7,  name:"Egg",                 cal:155, pro:13,  carb:1.1,  fat:11,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🥚" },
  { id:8,  name:"Egg White",           cal:52,  pro:11,  carb:0.7,  fat:0.2,  srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🥚" },
  { id:9,  name:"Shrimp / Prawns",     cal:99,  pro:24,  carb:0.2,  fat:0.3,  srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🦐" },
  { id:10, name:"Sardines",            cal:208, pro:25,  carb:0,    fat:11,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🐟" },
  { id:11, name:"Turkey Breast",       cal:135, pro:30,  carb:0,    fat:1,    srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🦃" },
  { id:12, name:"Rohu Fish",           cal:97,  pro:17,  carb:0,    fat:2.7,  srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🐟" },
  { id:13, name:"Chicken Curry",       cal:180, pro:18,  carb:5,    fat:9,    srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🍛" },
  { id:14, name:"Mutton Biryani",      cal:290, pro:14,  carb:35,   fat:10,   srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🍛" },
  { id:15, name:"Boiled Chicken",      cal:150, pro:28,  carb:0,    fat:3.5,  srv:100, unit:"g",  cat:"Non-Veg",    emoji:"🍗" },

  // ── Vegetables ──
  { id:16, name:"Broccoli",            cal:34,  pro:2.8, carb:7,    fat:0.4,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥦" },
  { id:17, name:"Spinach",             cal:23,  pro:2.9, carb:3.6,  fat:0.4,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥬" },
  { id:18, name:"Sweet Potato",        cal:86,  pro:1.6, carb:20,   fat:0.1,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🍠" },
  { id:19, name:"Potato",              cal:77,  pro:2,   carb:17,   fat:0.1,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥔" },
  { id:20, name:"Carrot",              cal:41,  pro:0.9, carb:10,   fat:0.2,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥕" },
  { id:21, name:"Tomato",              cal:18,  pro:0.9, carb:3.9,  fat:0.2,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🍅" },
  { id:22, name:"Cauliflower",         cal:25,  pro:1.9, carb:5,    fat:0.3,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥦" },
  { id:23, name:"Bottle Gourd (Lauki)",cal:14,  pro:0.6, carb:3.4,  fat:0.1,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥒" },
  { id:24, name:"Bitter Gourd (Karela)",cal:17, pro:1,   carb:3.7,  fat:0.2,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥒" },
  { id:25, name:"Peas (Green)",        cal:81,  pro:5.4, carb:14,   fat:0.4,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🟢" },
  { id:26, name:"Mushroom",            cal:22,  pro:3.1, carb:3.3,  fat:0.3,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🍄" },
  { id:27, name:"Cabbage",             cal:25,  pro:1.3, carb:5.8,  fat:0.1,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥬" },
  { id:28, name:"Eggplant (Baingan)",  cal:25,  pro:1,   carb:6,    fat:0.2,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🍆" },
  { id:29, name:"Cucumber",            cal:16,  pro:0.7, carb:3.6,  fat:0.1,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🥒" },
  { id:30, name:"Capsicum / Bell Pepper",cal:31,pro:1,   carb:6,    fat:0.3,  srv:100, unit:"g",  cat:"Vegetables", emoji:"🫑" },

  // ── Fruits ──
  { id:31, name:"Banana",              cal:89,  pro:1.1, carb:23,   fat:0.3,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🍌" },
  { id:32, name:"Apple",               cal:52,  pro:0.3, carb:14,   fat:0.2,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🍎" },
  { id:33, name:"Mango",               cal:60,  pro:0.8, carb:15,   fat:0.4,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🥭" },
  { id:34, name:"Papaya",              cal:43,  pro:0.5, carb:11,   fat:0.3,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🍈" },
  { id:35, name:"Guava",               cal:68,  pro:2.6, carb:14,   fat:1,    srv:100, unit:"g",  cat:"Fruit",      emoji:"🟢" },
  { id:36, name:"Watermelon",          cal:30,  pro:0.6, carb:8,    fat:0.2,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🍉" },
  { id:37, name:"Orange",              cal:47,  pro:0.9, carb:12,   fat:0.1,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🍊" },
  { id:38, name:"Avocado",             cal:160, pro:2,   carb:9,    fat:15,   srv:100, unit:"g",  cat:"Fruit",      emoji:"🥑" },
  { id:39, name:"Pomegranate",         cal:83,  pro:1.7, carb:19,   fat:1.2,  srv:100, unit:"g",  cat:"Fruit",      emoji:"🍎" },

  // ── Grains & Carbs ──
  { id:40, name:"Brown Rice",          cal:216, pro:5,   carb:45,   fat:1.8,  srv:100, unit:"g",  cat:"Grains",     emoji:"🍚" },
  { id:41, name:"White Rice",          cal:130, pro:2.7, carb:28,   fat:0.3,  srv:100, unit:"g",  cat:"Grains",     emoji:"🍚" },
  { id:42, name:"Oatmeal",             cal:389, pro:17,  carb:66,   fat:7,    srv:100, unit:"g",  cat:"Grains",     emoji:"🫙" },
  { id:43, name:"Quinoa",              cal:120, pro:4.4, carb:22,   fat:1.9,  srv:100, unit:"g",  cat:"Grains",     emoji:"🌾" },
  { id:44, name:"Whole Wheat Bread",   cal:247, pro:13,  carb:41,   fat:3.4,  srv:100, unit:"g",  cat:"Grains",     emoji:"🍞" },
  { id:45, name:"Pasta (Whole Wheat)", cal:124, pro:5,   carb:24,   fat:1,    srv:100, unit:"g",  cat:"Grains",     emoji:"🍝" },
  { id:46, name:"Roti / Chapati",      cal:297, pro:9,   carb:55,   fat:4,    srv:100, unit:"g",  cat:"Grains",     emoji:"🫓" },
  { id:47, name:"Poha",                cal:333, pro:6.5, carb:68,   fat:3.8,  srv:100, unit:"g",  cat:"Grains",     emoji:"🍚" },
  { id:48, name:"Idli",                cal:58,  pro:1.9, carb:12,   fat:0.1,  srv:100, unit:"g",  cat:"Grains",     emoji:"🥟" },
  { id:49, name:"Dosa",                cal:133, pro:3.5, carb:22,   fat:3.7,  srv:100, unit:"g",  cat:"Grains",     emoji:"🫓" },

  // ── Legumes & Pulses (Veg Protein) ──
  { id:50, name:"Lentils (Dal)",        cal:116, pro:9,   carb:20,   fat:0.4,  srv:100, unit:"g",  cat:"Legumes",    emoji:"🫘" },
  { id:51, name:"Chickpeas (Chhole)",   cal:164, pro:8.9, carb:27,   fat:2.6,  srv:100, unit:"g",  cat:"Legumes",    emoji:"🫘" },
  { id:52, name:"Black Beans",          cal:132, pro:8.9, carb:24,   fat:0.5,  srv:100, unit:"g",  cat:"Legumes",    emoji:"🫘" },
  { id:53, name:"Rajma (Kidney Beans)", cal:127, pro:8.7, carb:22.8, fat:0.5,  srv:100, unit:"g",  cat:"Legumes",    emoji:"🫘" },
  { id:54, name:"Moong Dal (Sprouts)",  cal:105, pro:7,   carb:19,   fat:0.6,  srv:100, unit:"g",  cat:"Legumes",    emoji:"🌱" },
  { id:55, name:"Soybean",              cal:173, pro:16.6,carb:10,   fat:9,    srv:100, unit:"g",  cat:"Legumes",    emoji:"🫘" },
  { id:56, name:"Tofu",                 cal:76,  pro:8,   carb:1.9,  fat:4.8,  srv:100, unit:"g",  cat:"Legumes",    emoji:"🟨" },
  { id:57, name:"Paneer (Cottage Ch.)", cal:265, pro:18,  carb:3.4,  fat:20,   srv:100, unit:"g",  cat:"Dairy",      emoji:"🧀" },

  // ── Dairy & Beverages ──
  { id:58, name:"Whole Milk",           cal:61,  pro:3.2, carb:4.8,  fat:3.3,  srv:100, unit:"ml", cat:"Dairy",      emoji:"🥛" },
  { id:59, name:"Greek Yogurt",         cal:59,  pro:10,  carb:3.6,  fat:0.4,  srv:100, unit:"g",  cat:"Dairy",      emoji:"🫙" },
  { id:60, name:"Curd / Dahi",          cal:61,  pro:3.5, carb:4.7,  fat:3.3,  srv:100, unit:"g",  cat:"Dairy",      emoji:"🫙" },
  { id:61, name:"Lassi (Plain)",        cal:70,  pro:3.5, carb:8,    fat:3,    srv:100, unit:"ml", cat:"Dairy",      emoji:"🥛" },
  { id:62, name:"Buttermilk (Chaas)",   cal:40,  pro:3.3, carb:4.8,  fat:0.9,  srv:100, unit:"ml", cat:"Dairy",      emoji:"🥛" },
  { id:63, name:"Orange Juice",         cal:45,  pro:0.7, carb:10,   fat:0.2,  srv:100, unit:"ml", cat:"Beverages",  emoji:"🍊" },
  { id:64, name:"Coconut Water",        cal:19,  pro:0.7, carb:3.7,  fat:0.2,  srv:100, unit:"ml", cat:"Beverages",  emoji:"🥥" },
  { id:65, name:"Green Tea",            cal:2,   pro:0.2, carb:0.4,  fat:0,    srv:100, unit:"ml", cat:"Beverages",  emoji:"🍵" },

  // ── Nuts, Seeds & Healthy Fats ──
  { id:66, name:"Almonds",              cal:579, pro:21,  carb:22,   fat:50,   srv:100, unit:"g",  cat:"Nuts",       emoji:"🌰" },
  { id:67, name:"Walnuts",              cal:654, pro:15,  carb:14,   fat:65,   srv:100, unit:"g",  cat:"Nuts",       emoji:"🌰" },
  { id:68, name:"Peanut Butter",        cal:588, pro:25,  carb:20,   fat:50,   srv:100, unit:"g",  cat:"Nuts",       emoji:"🥜" },
  { id:69, name:"Chia Seeds",           cal:486, pro:17,  carb:42,   fat:31,   srv:100, unit:"g",  cat:"Nuts",       emoji:"🌱" },
  { id:70, name:"Flaxseeds",            cal:534, pro:18,  carb:29,   fat:42,   srv:100, unit:"g",  cat:"Nuts",       emoji:"🌱" },
  { id:71, name:"Cashews",              cal:553, pro:18,  carb:30,   fat:44,   srv:100, unit:"g",  cat:"Nuts",       emoji:"🌰" },
];

const DIET_PLANS = {
  lose: {
    name:"Weight Loss Plan", desc:"High protein, caloric deficit",
    recs:["Aim for 1.6–2.2g protein per kg body weight","Focus on whole foods and vegetables","Limit processed foods & added sugars","Stay hydrated — drink 8+ glasses of water","Include 30+ min cardio daily"],
    meals:{ breakfast:["Greek Yogurt with berries","Oatmeal with nuts","Egg white omelet"], lunch:["Grilled chicken salad","Tuna wrap","Quinoa bowl"], dinner:["Salmon with vegetables","Lean beef stir-fry","Turkey breast with sweet potato"], snacks:["Apple with almond butter","Protein shake","Carrot sticks with hummus"] }
  },
  gain: {
    name:"Muscle Gain Plan", desc:"High protein & carbs, caloric surplus",
    recs:["Consume 2.2–3.3g protein per kg body weight","Increase carb intake for energy","Eat every 3–4 hours","Focus on compound exercises","Get 7–9 hours of sleep"],
    meals:{ breakfast:["Oatmeal with eggs and banana","Whole milk smoothie","Pancakes with protein"], lunch:["Rice with chicken and avocado","Pasta with meat sauce","Sandwich with lean meats"], dinner:["Beef with rice and vegetables","Salmon with potatoes","Chicken pasta"], snacks:["Mass gainer shake","Nuts and dried fruit","Peanut butter toast"] }
  },
  maintain: {
    name:"Maintenance Plan", desc:"Balanced macros, sustainable eating",
    recs:["Eat a variety of whole foods","Balance macros based on activity","Practice mindful eating","Stay consistent with meal timing","Mix cardio and strength training"],
    meals:{ breakfast:["Balanced smoothie bowl","Whole grain toast with eggs","Yogurt parfait"], lunch:["Mixed grain bowl","Vegetable soup with bread","Grilled fish salad"], dinner:["Lean protein with vegetables","Stir-fry with brown rice","Bean and vegetable curry"], snacks:["Fresh fruit","Mixed nuts","Hummus with veggies"] }
  }
};

function genHistory() {
  return ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((day,i) => ({
    day, date: new Date(Date.now()-(6-i)*86400000).toLocaleDateString(),
    calories: Math.round(1800+Math.random()*700),
    protein: Math.round(100+Math.random()*80),
    carbs: Math.round(150+Math.random()*100),
    fat: Math.round(50+Math.random()*40),
    goal: 2200,
  }));
}

const INIT_MEALS = {
  breakfast:[
    { id:"b1", name:"Oatmeal",        qty:80,  unit:"g",  cal:311, pro:13.6, carb:52.8, fat:5.6  },
    { id:"b2", name:"Egg",            qty:150, unit:"g",  cal:232, pro:19.5, carb:1.7,  fat:16.5 },
  ],
  lunch:[
    { id:"l1", name:"Chicken Breast", qty:150, unit:"g",  cal:247, pro:46.5, carb:0,    fat:5.4  },
    { id:"l2", name:"Brown Rice",     qty:150, unit:"g",  cal:324, pro:7.5,  carb:67.5, fat:2.7  },
  ],
  dinner:[], snacks:[
    { id:"s1", name:"Banana",         qty:120, unit:"g",  cal:107, pro:1.3,  carb:27.6, fat:0.36 },
  ],
};

function createEmptyMeals() {
  return {
    breakfast: [],
    lunch: [],
    dinner: [],
    snacks: [],
  };
}

function freshHistory(goalValue = 2200) {
  return ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((day, i) => ({
    day,
    date: new Date(Date.now() - (6 - i) * 86400000).toLocaleDateString(),
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    goal: goalValue,
  }));
}

const MEAL_SEQUENCE = ["breakfast", "lunch", "snacks", "dinner"];
const MEAL_LABELS = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Snack",
  dinner: "Dinner",
};

const NEXT_MEAL_BLUEPRINTS = [
  {
    id: "protein-yogurt-bowl",
    label: "Protein Yogurt Bowl",
    mealTypes: ["breakfast", "snacks"],
    tags: ["protein", "light"],
    goals: ["lose", "maintain", "gain"],
    note: "A quick protein-first option that still gives you enough carbs to feel satisfied.",
    items: [["Greek Yogurt", 200], ["Banana", 100], ["Chia Seeds", 12]],
  },
  {
    id: "power-oats-eggs",
    label: "Power Oats + Egg Whites",
    mealTypes: ["breakfast"],
    tags: ["protein", "balanced"],
    goals: ["lose", "maintain", "gain"],
    note: "Great when you need a clean breakfast that lifts both protein and steady energy.",
    items: [["Oatmeal", 60], ["Egg White", 180], ["Orange", 130]],
  },
  {
    id: "light-reset-breakfast",
    label: "Light Reset Breakfast",
    mealTypes: ["breakfast", "snacks"],
    tags: ["light", "reset"],
    goals: ["lose", "maintain"],
    note: "Keeps you light and hydrated when calories are already tight for the day.",
    items: [["Greek Yogurt", 150], ["Cucumber", 180], ["Green Tea", 250]],
  },
  {
    id: "growth-breakfast",
    label: "Growth Breakfast Stack",
    mealTypes: ["breakfast"],
    tags: ["protein", "carb", "gain"],
    goals: ["gain"],
    note: "Built for muscle-gain mornings when you still have room to push calories up.",
    items: [["Oatmeal", 80], ["Whole Milk", 250], ["Banana", 130], ["Peanut Butter", 20]],
  },
  {
    id: "lean-chicken-plate",
    label: "Lean Chicken Plate",
    mealTypes: ["lunch", "dinner"],
    tags: ["protein", "balanced"],
    goals: ["lose", "maintain", "gain"],
    note: "High protein with moderate carbs, so you recover well without overshooting calories.",
    items: [["Chicken Breast", 150], ["Brown Rice", 140], ["Broccoli", 120]],
  },
  {
    id: "paneer-roti-combo",
    label: "Paneer Roti Combo",
    mealTypes: ["lunch", "dinner"],
    tags: ["protein", "balanced", "veg"],
    goals: ["lose", "maintain", "gain"],
    note: "Balanced vegetarian plate with enough protein to keep the next meal easier.",
    items: [["Paneer (Cottage Ch.)", 120], ["Roti / Chapati", 90], ["Cucumber", 150]],
  },
  {
    id: "dal-quinoa-bowl",
    label: "Dal Quinoa Bowl",
    mealTypes: ["lunch", "dinner"],
    tags: ["protein", "balanced", "veg"],
    goals: ["lose", "maintain", "gain"],
    note: "A clean fiber-rich bowl when you want something filling but not heavy.",
    items: [["Lentils (Dal)", 220], ["Quinoa", 160], ["Spinach", 100]],
  },
  {
    id: "muscle-rice-plate",
    label: "Muscle Rice Plate",
    mealTypes: ["lunch", "dinner"],
    tags: ["protein", "carb", "gain"],
    goals: ["gain", "maintain"],
    note: "Good for muscle gain days when you still need real fuel and not just a snack.",
    items: [["Chicken Breast", 180], ["Brown Rice", 180], ["Avocado", 70]],
  },
  {
    id: "rajma-recovery-plate",
    label: "Rajma Recovery Plate",
    mealTypes: ["lunch", "dinner"],
    tags: ["balanced", "veg", "carb"],
    goals: ["maintain", "gain", "lose"],
    note: "A comfort-style option that still lands nicely on protein, carbs, and satiety.",
    items: [["Rajma (Kidney Beans)", 220], ["Brown Rice", 140], ["Curd / Dahi", 120]],
  },
  {
    id: "reset-dinner",
    label: "Reset Dinner",
    mealTypes: ["dinner", "snacks"],
    tags: ["light", "reset"],
    goals: ["lose", "maintain"],
    note: "Best when the day is already full and you want something calm instead of another heavy meal.",
    items: [["Buttermilk (Chaas)", 250], ["Cucumber", 200], ["Apple", 120]],
  },
  {
    id: "protein-snack-box",
    label: "Protein Snack Box",
    mealTypes: ["snacks"],
    tags: ["protein", "light"],
    goals: ["lose", "maintain", "gain"],
    note: "A high-satiety snack that tops up protein without blowing the calorie budget.",
    items: [["Greek Yogurt", 180], ["Almonds", 15], ["Apple", 120]],
  },
  {
    id: "egg-white-refuel",
    label: "Egg White Refuel",
    mealTypes: ["snacks"],
    tags: ["protein", "light"],
    goals: ["lose", "maintain", "gain"],
    note: "Simple protein top-up when the main issue is low protein, not low calories.",
    items: [["Egg White", 180], ["Orange", 150]],
  },
  {
    id: "chaas-sprouts",
    label: "Chaas + Sprouts Refresher",
    mealTypes: ["snacks", "lunch"],
    tags: ["protein", "light", "veg"],
    goals: ["lose", "maintain"],
    note: "Hydrating and easy on digestion while still nudging protein and fiber upward.",
    items: [["Buttermilk (Chaas)", 250], ["Moong Dal (Sprouts)", 140], ["Cucumber", 120]],
  },
  {
    id: "gain-snack",
    label: "Mass Snack",
    mealTypes: ["snacks"],
    tags: ["protein", "carb", "gain"],
    goals: ["gain"],
    note: "Compact calories for muscle gain when you still have room left to use.",
    items: [["Whole Milk", 250], ["Peanut Butter", 20], ["Banana", 120]],
  },
];

const DAMAGE_CONTROL_BLUEPRINTS = [
  {
    id: "hydration-reset-plate",
    label: "Hydration Reset Plate",
    note: "Very light and digestion-friendly so the rest of the day settles down instead of spiraling.",
    items: [["Buttermilk (Chaas)", 250], ["Cucumber", 180], ["Greek Yogurt", 140]],
  },
  {
    id: "protein-reset-plate",
    label: "Protein Reset Plate",
    note: "Keeps dinner light while still pushing protein up, which helps recovery after a high-calorie day.",
    items: [["Egg White", 180], ["Cucumber", 150], ["Orange", 140]],
  },
  {
    id: "sprout-refresh-bowl",
    label: "Sprout Refresh Bowl",
    note: "A clean vegetarian reset with fiber, hydration, and enough protein to stop late-night snacking.",
    items: [["Moong Dal (Sprouts)", 150], ["Buttermilk (Chaas)", 250], ["Cucumber", 120]],
  },
  {
    id: "gentle-dal-dinner",
    label: "Gentle Dal Dinner",
    note: "For days when you still need a real meal, but want it soft on calories and easier to digest.",
    items: [["Lentils (Dal)", 180], ["Spinach", 100], ["Curd / Dahi", 120]],
  },
];

const CHEAT_MEAL_TYPE_OPTIONS = [
  { value: "fried_fast_food", label: "Fried / Fast Food" },
  { value: "dessert_sweet", label: "Dessert / Sweet" },
  { value: "heavy_indian", label: "Heavy Indian Meal" },
  { value: "buffet_party", label: "Buffet / Party Meal" },
  { value: "late_night_snack", label: "Late-night Snack" },
  { value: "drinks_combo", label: "Drinks + Snacks" },
];

function getCurrentTimeValue() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

function createCheatMealCheckIn() {
  return {
    status: "unknown",
    mealType: "dinner",
    cheatType: "fried_fast_food",
    mealName: "",
    time: getCurrentTimeValue(),
  };
}

function clampValue(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function roundFoodValue(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function getMacroTargets(user, calorieGoal) {
  const goalKey = user.goal || "maintain";
  const ratios = goalKey === "gain"
    ? { protein: 0.28, carbs: 0.47, fat: 0.25, proteinPerKg: 2 }
    : goalKey === "lose"
      ? { protein: 0.34, carbs: 0.36, fat: 0.3, proteinPerKg: 1.8 }
      : { protein: 0.3, carbs: 0.42, fat: 0.28, proteinPerKg: 1.6 };

  return {
    protein: Math.max(Math.round((user.weight || 70) * ratios.proteinPerKg), Math.round(calorieGoal * ratios.protein / 4)),
    carbs: Math.round(calorieGoal * ratios.carbs / 4),
    fat: Math.round(calorieGoal * ratios.fat / 9),
  };
}

function getPreferredMealType(meals, remainingCalories) {
  const hour = new Date().getHours();
  const timeSlot = hour < 11 ? "breakfast" : hour < 15 ? "lunch" : hour < 18 ? "snacks" : "dinner";
  const startIndex = MEAL_SEQUENCE.indexOf(timeSlot);
  const orderedTypes = [...MEAL_SEQUENCE.slice(startIndex), ...MEAL_SEQUENCE.slice(0, startIndex)];
  return orderedTypes.find((mealType) => meals[mealType]?.length === 0) || (remainingCalories > 260 ? "dinner" : "snacks");
}

function getMealTargetCalories(mealType, remainingCalories, calorieGoal, userGoal) {
  if (remainingCalories <= 0) {
    return 140;
  }

  if (mealType === "snacks") {
    return clampValue(Math.min(remainingCalories, userGoal === "gain" ? 320 : 230), 120, userGoal === "gain" ? 340 : 240);
  }

  if (mealType === "breakfast") {
    return clampValue(Math.min(remainingCalories, userGoal === "gain" ? 620 : 430), 220, userGoal === "gain" ? 650 : 460);
  }

  return clampValue(Math.min(remainingCalories, userGoal === "gain" ? 760 : 540), 260, userGoal === "gain" ? 780 : 580);
}

function buildFoodLookup(foods) {
  return foods.reduce((acc, food) => {
    acc[food.name] = normalizeFoodRecord(food);
    return acc;
  }, {});
}

function hydrateBlueprint(blueprint, foodLookup) {
  const items = blueprint.items
    .map(([foodName, qty]) => {
      const food = foodLookup[foodName];
      if (!food) return null;
      const ratio = qty / (food.srv || 100);
      return {
        id: food.id,
        name: food.name,
        emoji: food.emoji,
        qty,
        unit: food.unit,
        cal: Math.round(food.cal * ratio),
        pro: roundFoodValue(food.pro * ratio),
        carb: roundFoodValue(food.carb * ratio),
        fat: roundFoodValue(food.fat * ratio),
        cat: food.cat,
      };
    })
    .filter(Boolean);

  if (!items.length) return null;

  return {
    ...blueprint,
    items,
    totals: {
      cal: Math.round(items.reduce((sum, item) => sum + item.cal, 0)),
      pro: roundFoodValue(items.reduce((sum, item) => sum + item.pro, 0)),
      carb: roundFoodValue(items.reduce((sum, item) => sum + item.carb, 0)),
      fat: roundFoodValue(items.reduce((sum, item) => sum + item.fat, 0)),
    },
  };
}

function buildNextMealRecommendation({ user, calorieGoal, totCal, totMacros, meals, foods }) {
  const macroTargets = getMacroTargets(user, calorieGoal);
  const remainingCalories = calorieGoal - totCal;
  const macroLeft = {
    protein: Math.max(0, macroTargets.protein - totMacros.pro),
    carbs: Math.max(0, macroTargets.carbs - totMacros.carb),
    fat: Math.max(0, macroTargets.fat - totMacros.fat),
  };
  const mealType = getPreferredMealType(meals, remainingCalories);
  const targetCalories = getMealTargetCalories(mealType, remainingCalories, calorieGoal, user.goal);
  const foodLookup = buildFoodLookup(foods);

  const strategy = remainingCalories <= 0
    ? "reset"
    : macroLeft.protein >= 25
      ? "protein"
      : user.goal === "gain" && (remainingCalories >= 420 || macroLeft.carbs >= 45)
        ? "grow"
        : remainingCalories < 220
          ? "light"
          : "balanced";

  const scoredOptions = NEXT_MEAL_BLUEPRINTS
    .filter((blueprint) => blueprint.mealTypes.includes(mealType) && blueprint.goals.includes(user.goal || "maintain"))
    .map((blueprint) => hydrateBlueprint(blueprint, foodLookup))
    .filter(Boolean)
    .map((option) => {
      let score = 100 - Math.abs(option.totals.cal - targetCalories) * 0.28;

      if (strategy === "reset") score += option.tags.includes("reset") || option.tags.includes("light") ? 30 : -22;
      if (strategy === "protein") score += option.tags.includes("protein") ? 28 : -10;
      if (strategy === "grow") score += option.tags.includes("gain") || option.tags.includes("carb") ? 22 : -8;
      if (strategy === "light") score += option.tags.includes("light") ? 22 : -12;
      if (strategy === "balanced") score += option.tags.includes("balanced") ? 16 : 0;

      score += Math.min(option.totals.pro, macroLeft.protein) * 1.6;
      score += Math.min(option.totals.carb, macroLeft.carbs) * (user.goal === "gain" ? 0.75 : 0.35);
      score += Math.min(option.totals.fat, macroLeft.fat) * 0.35;

      if (remainingCalories <= 0 && option.totals.cal > 220) score -= 25;
      if (user.goal === "lose" && option.totals.cal > targetCalories + 120) score -= 18;
      if (user.goal === "gain" && option.totals.cal < targetCalories - 120) score -= 8;

      return { ...option, mealType, score };
    })
    .sort((left, right) => right.score - left.score);

  const topOptions = scoredOptions.slice(0, 3);
  const primaryOption = topOptions[0] || null;

  if (!primaryOption) {
    return null;
  }

  const headline = remainingCalories <= 0
    ? `Keep ${MEAL_LABELS[mealType]} light`
    : strategy === "protein"
      ? `Protein-first ${MEAL_LABELS[mealType].toLowerCase()}`
      : strategy === "grow"
        ? `Fuel your next ${MEAL_LABELS[mealType].toLowerCase()}`
        : `Best next ${MEAL_LABELS[mealType].toLowerCase()} move`;

  const reason = remainingCalories <= 0
    ? `You're already about ${Math.abs(remainingCalories)} kcal over goal, so the next meal should calm hunger without adding much damage.`
    : strategy === "protein"
      ? `You're still short on protein by ${macroLeft.protein}g, so this recommendation pushes protein first and keeps calories practical.`
      : strategy === "grow"
        ? `You still have ${remainingCalories} kcal left, so this suggestion uses that room to support recovery and muscle gain.`
        : `You still have ${remainingCalories} kcal left, so this suggestion keeps the day balanced and easier to finish well.`;

  return {
    mealType,
    mealLabel: MEAL_LABELS[mealType],
    targetCalories,
    remainingCalories,
    macroTargets,
    macroLeft,
    strategy,
    headline,
    reason,
    coachLine: `${headline}: ${primaryOption.label} fits well right now at about ${primaryOption.totals.cal} kcal with ${primaryOption.totals.pro}g protein.`,
    options: topOptions,
  };
}

function buildDamageControlPlan({ user, calorieGoal, totCal, totMacros, meals, foods, water, cheatMealCheckIn }) {
  if (!cheatMealCheckIn || cheatMealCheckIn.status !== "yes") {
    return null;
  }

  if (!String(cheatMealCheckIn.mealName || "").trim() || !cheatMealCheckIn.time) {
    return null;
  }

  const allItems = Object.values(meals).flat();
  const macroTargets = getMacroTargets(user, calorieGoal);
  const cheatImpactMap = {
    fried_fast_food: 420,
    dessert_sweet: 320,
    heavy_indian: 480,
    buffet_party: 650,
    late_night_snack: 280,
    drinks_combo: 360,
  };
  const mealTiming = cheatMealCheckIn.time || "20:00";
  const [hoursText = "20"] = mealTiming.split(":");
  const cheatHour = Number(hoursText) || 20;
  const estimatedCheatImpact = cheatImpactMap[cheatMealCheckIn.cheatType] || 350;
  const effectiveCalories = totCal + estimatedCheatImpact;
  const surplus = effectiveCalories - calorieGoal;
  const fatOver = totMacros.fat - macroTargets.fat;
  const carbOver = totMacros.carb - macroTargets.carbs;
  const proteinGap = Math.max(0, macroTargets.protein - totMacros.pro);
  const heavyKeywords = [
    "biryani", "pizza", "burger", "fried", "fries", "butter", "cream", "mutton", "peanut butter",
    "snickers", "twix", "chips", "crisps", "halva", "baklava", "nuggets", "lasagna", "bacon"
  ];
  const heavyItems = allItems.filter((item) =>
    item.cal >= 320 ||
    heavyKeywords.some((keyword) => item.name.toLowerCase().includes(keyword)) ||
    (item.fat || 0) >= 16
  );

  const severity = surplus >= 450 || heavyItems.length >= 2 || fatOver >= 18 || cheatMealCheckIn.cheatType === "buffet_party"
    ? "high"
    : surplus >= 220 || fatOver >= 10 || carbOver >= 35 || cheatMealCheckIn.cheatType === "heavy_indian"
      ? "moderate"
      : "mild";

  const tonightCaloriesCap = cheatHour >= 21
    ? severity === "high" ? 140 : severity === "moderate" ? 180 : 220
    : severity === "high" ? 180 : severity === "moderate" ? 230 : 280;
  const walkMinutes = cheatHour >= 21
    ? severity === "high" ? 35 : severity === "moderate" ? 25 : 15
    : severity === "high" ? 30 : severity === "moderate" ? 20 : 12;
  const hydrationTargetMl = clampValue(Math.round((user.weight || 70) * 33 + (severity === "high" ? 500 : 300)), 2200, 3400);
  const currentHydrationMl = (water || 0) * 250;
  const hydrationLeftMl = Math.max(0, hydrationTargetMl - currentHydrationMl);
  const tomorrowCaloriesTarget = Math.max(
    1400,
    Math.round(
      calorieGoal * (
        severity === "high" ? 0.88 : severity === "moderate" ? 0.92 : 0.96
      )
    )
  );
  const foodLookup = buildFoodLookup(foods);

  const resetMeal = DAMAGE_CONTROL_BLUEPRINTS
    .map((blueprint) => hydrateBlueprint(blueprint, foodLookup))
    .filter(Boolean)
    .map((option) => {
      let score = 100 - Math.abs(option.totals.cal - tonightCaloriesCap) * 0.35;
      score -= option.totals.fat * 1.4;
      score += Math.min(option.totals.pro, proteinGap) * 1.2;
      if (option.totals.cal > tonightCaloriesCap + 60) score -= 18;
      return { ...option, mealType: "dinner", score };
    })
    .sort((left, right) => right.score - left.score)[0] || null;

  const cheatTypeLabel = CHEAT_MEAL_TYPE_OPTIONS.find((option) => option.value === cheatMealCheckIn.cheatType)?.label || "Cheat meal";
  const triggerSummary = `${cheatMealCheckIn.mealName || "This cheat meal"} (${cheatTypeLabel}) was logged for ${MEAL_LABELS[cheatMealCheckIn.mealType]} around ${cheatMealCheckIn.time}, so the reset plan is tuned to that timing and likely calorie hit.`;

  const title = severity === "high"
    ? "Cheat Meal Damage Control"
    : severity === "moderate"
      ? "Smart Reset Plan"
      : "Mini Recovery Reset";

  const message = severity === "high"
    ? "No punishment, no crash diet. Just a calm reset tonight and a tighter tomorrow."
    : severity === "moderate"
      ? "You don't need to overcorrect. A lighter evening and a cleaner tomorrow will do the job."
      : "A small reset now keeps one indulgent meal from turning into a messy 2-day streak.";

  const tonightSteps = [
    `${walkMinutes} min walk after your next meal`,
    `Keep dinner under about ${tonightCaloriesCap} kcal`,
    `No random late-night snacks after the reset meal`,
  ];

  const tomorrowSteps = [
    `Start with a protein-first breakfast`,
    `Aim for about ${tomorrowCaloriesTarget} kcal tomorrow`,
    `Keep water near ${hydrationTargetMl} ml`,
  ];

  return {
    severity,
    title,
    message,
    triggerSummary,
    cheatMealCheckIn,
    effectiveCalories,
    estimatedCheatImpact,
    surplus,
    fatOver,
    carbOver,
    proteinGap,
    heavyItems: heavyItems.map((item) => ({ name: item.name, cal: item.cal })),
    walkMinutes,
    tonightCaloriesCap,
    hydrationTargetMl,
    hydrationLeftMl,
    tomorrowCaloriesTarget,
    resetMeal,
    tonightSteps,
    tomorrowSteps,
    coachLine: `${title}: ${triggerSummary} Tonight, keep it light, walk ${walkMinutes} minutes, and use a calm reset meal instead of trying to starve tomorrow.`,
  };
}

// ─────────────────────────────────────────────
// TOAST
// ─────────────────────────────────────────────
let tid = 0;
const tListeners = new Set();
function toast(msg, type="success") {
  const id = ++tid;
  tListeners.forEach(f => f({id,msg,type}));
  setTimeout(() => tListeners.forEach(f => f({id,remove:true})), 3500);
}
function Toasts() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const h = (t) => setList(p => t.remove ? p.filter(x=>x.id!==t.id) : [...p.slice(-3), t]);
    tListeners.add(h); return () => tListeners.delete(h);
  },[]);
  const bg = {success:"#10b981",error:"#ef4444",info:"#6366f1"};
  return (
    <div style={{position:"fixed",top:20,right:20,zIndex:9999,display:"flex",flexDirection:"column",gap:8}}>
      {list.map(t=>(
        <div key={t.id} style={{
          background:bg[t.type]||bg.success, color:"#fff", padding:"12px 18px",
          borderRadius:14, fontSize:13, fontWeight:600, minWidth:220,
          boxShadow:"0 8px 30px rgba(0,0,0,0.2)",
          animation:"slideInRight 0.3s cubic-bezier(.16,1,.3,1)"
        }}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// CONTEXT
// ─────────────────────────────────────────────
const Ctx = createContext();
const useApp = () => useContext(Ctx);
const DEFAULT_FOODS = FOODS.map((food) => normalizeFoodRecord(food, { source: "local-default" }));

function AppProvider({children}) {
  const [user, setUser] = useState(() => getStoredSession().user || DEFAULT_USER);
  const [auth, setAuth] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [dark, setDark] = useState(true);
  const [page, setPage] = useState("dashboard");
  const [meals, setMeals] = useState(createEmptyMeals);
  const [history, setHistory] = useState(() => freshHistory(calculateBMR(getStoredSession().user || DEFAULT_USER)));
  const [water, setWater] = useState(0);
  const [authMode, setAuthMode] = useState("login");
  const [referenceFoods, setReferenceFoods] = useState([]);
  const [referenceDbStatus, setReferenceDbStatus] = useState("loading");
  const [cheatMealCheckIn, setCheatMealCheckIn] = useState(createCheatMealCheckIn);
  const [mealTwinLookup, setMealTwinLookup] = useState({});

  const resetLocalTrackingState = useCallback((nextUser = DEFAULT_USER) => {
    const nextGoal = Number(nextUser.calorieGoal) || calculateBMR(nextUser);
    setMeals(createEmptyMeals());
    setHistory(freshHistory(nextGoal));
    setWater(0);
    setCheatMealCheckIn(createCheatMealCheckIn());
    setMealTwinLookup({});
    setPage("dashboard");
  }, []);

  const applyAuthenticatedSession = useCallback((sessionData, successMessage) => {
    const nextUser = mapServerUserToAppUser(sessionData?.user);
    storeSession({
      accessToken: sessionData?.tokens?.accessToken || "",
      refreshToken: sessionData?.tokens?.refreshToken || "",
      user: nextUser,
    });
    setUser(nextUser);
    resetLocalTrackingState(nextUser);
    setAuth(true);
    if (successMessage) {
      toast(successMessage);
    }
    return nextUser;
  }, [resetLocalTrackingState]);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      try {
        const storedSession = getStoredSession();

        if (!storedSession.refreshToken) {
          clearStoredSession();
          if (!active) return;
          setAuth(false);
          setUser(DEFAULT_USER);
          setAuthReady(true);
          return;
        }

        const restoredSession = await refreshStoredSession();
        if (!active) return;

        if (restoredSession?.user) {
          const nextUser = mapServerUserToAppUser(restoredSession.user);
          setUser(nextUser);
          resetLocalTrackingState(nextUser);
          setAuth(true);
        } else {
          setAuth(false);
          setUser(DEFAULT_USER);
        }
      } catch (error) {
        console.warn("Session restore failed.", error);
        if (!active) return;
        clearStoredSession();
        setAuth(false);
        setUser(DEFAULT_USER);
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, [resetLocalTrackingState]);

  useEffect(() => {
    let active = true;

    const loadReferenceFoods = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/public/foods/reference?limit=3000`);
        if (!res.ok) {
          throw new Error(`Reference API ${res.status}`);
        }

        const payload = await res.json();
        const remoteFoods = (payload.data?.foods || []).map(mapReferenceFoodToAppFood);

        if (!active) return;

        setReferenceFoods(remoteFoods);
        setReferenceDbStatus(remoteFoods.length ? "ready" : "empty");
      } catch (error) {
        console.warn("Reference food database unavailable, using built-in foods only.", error);
        if (!active) return;
        setReferenceFoods([]);
        setReferenceDbStatus("offline");
      }
    };

    loadReferenceFoods();

    return () => {
      active = false;
    };
  }, []);

  const goal = useMemo(() => Number(user.calorieGoal) || calculateBMR(user), [user]);
  const foods = useMemo(() => mergeFoodCatalogs(DEFAULT_FOODS, referenceFoods), [referenceFoods]);
  const totCal = useMemo(() => Object.values(meals).flat().reduce((s,i)=>s+i.cal,0), [meals]);
  const totMacros = useMemo(() => {
    const items = Object.values(meals).flat();
    return {
      pro: Math.round(items.reduce((s,i)=>s+i.pro,0)),
      carb: Math.round(items.reduce((s,i)=>s+i.carb,0)),
      fat: Math.round(items.reduce((s,i)=>s+i.fat,0)),
    };
  }, [meals]);
  const nextMealRecommendation = useMemo(
    () => buildNextMealRecommendation({ user, calorieGoal: goal, totCal, totMacros, meals, foods }),
    [user, goal, totCal, totMacros, meals, foods]
  );
  const damageControlPlan = useMemo(
    () => buildDamageControlPlan({ user, calorieGoal: goal, totCal, totMacros, meals, foods, water, cheatMealCheckIn }),
    [user, goal, totCal, totMacros, meals, foods, water, cheatMealCheckIn]
  );

  const addFood = useCallback((mealType, food, qty) => {
    const normalizedFood = normalizeFoodRecord(food);
    const r = qty / normalizedFood.srv;
    setMeals(p => ({...p, [mealType]: [...p[mealType], {
      id:`${mealType}-${Date.now()}`, name:normalizedFood.name, qty, unit:normalizedFood.unit,
      cal:Math.round(normalizedFood.cal*r), pro:Math.round(normalizedFood.pro*r*10)/10,
      carb:Math.round(normalizedFood.carb*r*10)/10, fat:Math.round(normalizedFood.fat*r*10)/10,
    }]}));
    toast(
      normalizedFood.hasCompleteMacros === false
        ? `${normalizedFood.name} added to ${mealType}. Calories tracked, macros unavailable.`
        : `${normalizedFood.name} added to ${mealType}!`
    );
  }, []);

  const addMealSuggestion = useCallback((suggestionOption, mealTypeOverride) => {
    if (!suggestionOption?.items?.length) return;
    const targetMealType = mealTypeOverride || suggestionOption.mealType || "snacks";

    setMeals((prev) => ({
      ...prev,
      [targetMealType]: [
        ...prev[targetMealType],
        ...suggestionOption.items.map((item, index) => ({
          id: `${targetMealType}-${Date.now()}-${index}`,
          name: item.name,
          qty: item.qty,
          unit: item.unit,
          cal: item.cal,
          pro: item.pro,
          carb: item.carb,
          fat: item.fat,
        })),
      ],
    }));

    toast(`${suggestionOption.label} added to ${targetMealType}!`);
  }, []);

  const removeFood = useCallback((mealType, id) => {
    setMeals(p => ({...p, [mealType]: p[mealType].filter(i=>i.id!==id)}));
    toast("Item removed","info");
  }, []);
  const generateMealTwins = useCallback(async (mealType, mealPayload) => {
    if (!mealType) return null;
    setMealTwinLookup((prev) => ({
      ...prev,
      [mealType]: {
        ...(prev[mealType] || {}),
        loading: true,
        error: "",
      },
    }));

    try {
      const res = await fetch(`${API_BASE_URL}/api/public/meals/twins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mealPayload),
      });

      if (!res.ok) {
        throw new Error(`Twin API ${res.status}`);
      }

      const payload = await res.json();
      const twinData = payload?.data || { original: {}, twins: [] };
      const fallbackData = buildLocalTwinSuggestion(mealPayload);
      const finalData = twinData?.twins?.length ? twinData : fallbackData;

      if (!finalData?.twins?.length) {
        setMealTwinLookup((prev) => ({
          ...prev,
          [mealType]: {
            loading: false,
            error: "No close twin found for this meal yet. Try after adding one more item.",
            data: null,
          },
        }));
        return null;
      }

      setMealTwinLookup((prev) => ({
        ...prev,
        [mealType]: {
          loading: false,
          error: "",
          data: finalData,
        },
      }));

      return finalData;
    } catch (error) {
      const fallbackData = buildLocalTwinSuggestion(mealPayload);
      if (fallbackData.twins.length) {
        setMealTwinLookup((prev) => ({
          ...prev,
          [mealType]: {
            loading: false,
            error: "",
            data: fallbackData,
          },
        }));
        return fallbackData;
      }

      console.warn("Meal twin generation failed.", error);
      setMealTwinLookup((prev) => ({
        ...prev,
        [mealType]: {
          ...(prev[mealType] || {}),
          loading: false,
          error: "Couldn't generate twins right now. Try again.",
        },
      }));
      return null;
    }
  }, []);
  const updateCheatMealCheckIn = useCallback((updates) => {
    setCheatMealCheckIn((prev) => ({ ...prev, ...updates }));
  }, []);
  const resetCheatMealCheckIn = useCallback((status = "unknown") => {
    setCheatMealCheckIn({
      ...createCheatMealCheckIn(),
      status,
    });
  }, []);

  const loginHandler = useCallback(async ({ email, password }) => {
    const payload = await requestApi("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: String(email || "").trim(),
        password,
      }),
    });

    const nextUser = mapServerUserToAppUser(payload.data?.user);
    applyAuthenticatedSession(
      payload.data,
      `Welcome back, ${nextUser.name?.split(" ")[0] || "there"}!`
    );
    return nextUser;
  }, [applyAuthenticatedSession]);

  const signupHandler = useCallback(async (profile) => {
    const payload = await requestApi("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: profile.name,
        email: String(profile.email || "").trim(),
        password: profile.password,
        age: Number(profile.age),
        weight: Number(profile.weight),
        height: Number(profile.height),
        gender: profile.gender,
        activityLevel: profile.activityLevel,
        goal: profile.goal,
        avatarId: profile.avatarId || "nova",
      }),
    });

    return applyAuthenticatedSession(payload.data, "Account created! Fresh profile ready");
  }, [applyAuthenticatedSession]);

  const logoutHandler = useCallback(async () => {
    const { refreshToken } = getStoredSession();

    try {
      if (refreshToken) {
        await requestApi("/api/auth/logout", {
          method: "POST",
          auth: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch (error) {
      console.warn("Logout request failed.", error);
    } finally {
      clearStoredSession();
      setAuth(false);
      setUser(DEFAULT_USER);
      resetLocalTrackingState(DEFAULT_USER);
      toast("See you soon!","info");
    }
  }, [resetLocalTrackingState]);

  const updateUserHandler = useCallback(async (updates) => {
    try {
      const payload = await requestApi("/api/auth/me", {
        method: "PUT",
        auth: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const nextUser = mapServerUserToAppUser(payload.data?.user);
      const { accessToken, refreshToken } = getStoredSession();
      const nextGoal = Number(nextUser.calorieGoal) || calculateBMR(nextUser);

      storeSession({ accessToken, refreshToken, user: nextUser });
      setUser(nextUser);
      setHistory((prev) => prev.map((entry) => ({ ...entry, goal: nextGoal })));
      toast("Profile updated!");
      return nextUser;
    } catch (error) {
      toast(error.message || "Could not update profile.","error");
      return false;
    }
  }, []);

  return (
    <Ctx.Provider value={{
      user, dark, setDark, page, setPage, meals, history, water, setWater,
      goal, totCal, totMacros, addFood, removeFood,
      nextMealRecommendation, damageControlPlan, addMealSuggestion,
      cheatMealCheckIn, updateCheatMealCheckIn, resetCheatMealCheckIn,
      mealTwinLookup, generateMealTwins,
      auth, authReady, login: loginHandler, signup: signupHandler, logout: logoutHandler, updateUser: updateUserHandler, authMode, setAuthMode,
      foods, referenceDbStatus, dietPlans: DIET_PLANS,
    }}>
      {children}
    </Ctx.Provider>
  );
}

// ─────────────────────────────────────────────
// DESIGN TOKENS (computed from dark mode)
// ─────────────────────────────────────────────
function useTheme() {
  const {dark} = useApp();
  return {
    bg:     dark ? "#0a0a0f" : "#f0f2ff",
    card:   dark ? "#13131f" : "#ffffff",
    card2:  dark ? "#1a1a2e" : "#f8f9ff",
    border: dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)",
    text:   dark ? "#f0f0ff" : "#0f0f1a",
    muted:  dark ? "#6b6b8a" : "#8888aa",
    glass:  dark ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.85)",
    accent: "#7c6ff7",
    grad:   "linear-gradient(135deg,#7c6ff7,#b06ef3)",
  };
}

const MOTION_EASE_SMOOTH = "cubic-bezier(0.22, 1, 0.36, 1)";
const MOTION_EASE_GENTLE = "cubic-bezier(0.4, 0, 0.2, 1)";

function usePrefersReducedMotion() {
  const getPreference = () => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }

    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  };

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(getPreference);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = (event) => setPrefersReducedMotion(event.matches);
    setPrefersReducedMotion(media.matches);

    if (media.addEventListener) {
      media.addEventListener("change", syncPreference);
      return () => media.removeEventListener("change", syncPreference);
    }

    media.addListener(syncPreference);
    return () => media.removeListener(syncPreference);
  }, []);

  return prefersReducedMotion;
}

function useAnimatedNumber(value, duration = 520) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [displayValue, setDisplayValue] = useState(Math.round(Number(value) || 0));
  const previousValueRef = useRef(Math.round(Number(value) || 0));

  useEffect(() => {
    const nextValue = Math.round(Number(value) || 0);

    if (prefersReducedMotion) {
      previousValueRef.current = nextValue;
      setDisplayValue(nextValue);
      return undefined;
    }

    const startValue = previousValueRef.current;
    if (startValue === nextValue) {
      setDisplayValue(nextValue);
      return undefined;
    }

    let frameId = 0;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      const currentValue = startValue + (nextValue - startValue) * eased;
      setDisplayValue(Math.round(currentValue));

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        previousValueRef.current = nextValue;
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frameId);
  }, [duration, prefersReducedMotion, value]);

  return displayValue;
}

function getMotionAnimation(prefersReducedMotion, name, duration = 460, delay = 0) {
  if (prefersReducedMotion) {
    return "none";
  }

  return `${name} ${duration}ms ${MOTION_EASE_SMOOTH} ${delay}ms both`;
}

function useModalDismiss(onClose, duration = 220) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (!isClosing) {
      return undefined;
    }

    if (prefersReducedMotion) {
      onClose();
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      onClose();
    }, duration);

    return () => window.clearTimeout(timeoutId);
  }, [duration, isClosing, onClose, prefersReducedMotion]);

  const requestClose = useCallback(() => {
    if (isClosing) {
      return;
    }

    if (prefersReducedMotion) {
      onClose();
      return;
    }

    setIsClosing(true);
  }, [isClosing, onClose, prefersReducedMotion]);

  return { isClosing, requestClose, prefersReducedMotion };
}

function NutriTrackLogo({
  size = 52,
  withText = true,
  stacked = false,
  subtitle = "Nutrition + AI Coach",
  titleSize,
  subtitleSize,
}) {
  const t = useTheme();
  const gap = stacked ? Math.max(14, Math.round(size * 0.22)) : Math.max(10, Math.round(size * 0.18));
  const resolvedTitleSize = titleSize || Math.max(18, Math.round(size * 0.44));
  const resolvedSubtitleSize = subtitleSize || Math.max(11, Math.round(size * 0.17));

  return (
    <div style={{
      display:"inline-flex",
      alignItems:"center",
      flexDirection:stacked?"column":"row",
      gap,
      textAlign:stacked?"center":"left",
    }}>
      <div style={{
        position:"relative",
        width:size,
        height:size,
        borderRadius:Math.round(size * 0.32),
        overflow:"hidden",
        flexShrink:0,
        background:"linear-gradient(155deg,#141428 0%,#201b43 44%,#0d4051 100%)",
        border:`1px solid ${t.border}`,
        boxShadow:`0 ${Math.round(size * 0.14)}px ${Math.round(size * 0.36)}px rgba(12,15,31,0.42), 0 ${Math.round(size * 0.08)}px ${Math.round(size * 0.22)}px rgba(124,111,247,0.22), inset 0 1px 0 rgba(255,255,255,0.22)`,
      }}>
        <div style={{
          position:"absolute",
          inset:Math.max(3, Math.round(size * 0.06)),
          borderRadius:Math.round(size * 0.26),
          background:"radial-gradient(circle at 26% 18%, rgba(255,255,255,0.24), transparent 34%), radial-gradient(circle at 76% 80%, rgba(45,212,191,0.2), transparent 28%), linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0.015))",
        }}/>
        <svg viewBox="0 0 64 64" style={{position:"absolute",inset:"14%"}} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="ntFlameMain" x1="18" y1="8" x2="52" y2="52" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E9DDFF"/>
              <stop offset="0.22" stopColor="#C392FF"/>
              <stop offset="0.58" stopColor="#7C6FF7"/>
              <stop offset="1" stopColor="#4F46E5"/>
            </linearGradient>
            <linearGradient id="ntRibbon" x1="29" y1="11" x2="48" y2="28" gradientUnits="userSpaceOnUse">
              <stop stopColor="#F7D4FF"/>
              <stop offset="0.52" stopColor="#E88BFF"/>
              <stop offset="1" stopColor="#A855F7"/>
            </linearGradient>
            <linearGradient id="ntOrbit" x1="24" y1="46" x2="51" y2="49" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity="0.92"/>
              <stop offset="0.48" stopColor="#91A6FF"/>
              <stop offset="1" stopColor="#5EEAD4"/>
            </linearGradient>
          </defs>
          <path
            d="M32 6.8C26 10.9 20.4 17.6 18.4 25.8C16.2 34.7 18.2 44.3 24.1 50.7C28.7 55.7 35.8 58.6 42.7 57C49.4 55.4 54.6 50.2 56 43.4C57.8 34.7 54.4 25.3 46.1 17C42.5 13.4 37.7 9.8 32 6.8Z"
            fill="url(#ntFlameMain)"
          />
          <path
            d="M31.4 10.7C36.1 10.9 40.4 12.7 44.1 16.1C40.1 16.8 36.9 18.6 34.4 21.5C32.5 23.8 31.4 26.2 31.2 28.9C28.5 26.9 25.7 25.7 22.9 25.5C24.4 19 27.3 14 31.4 10.7Z"
            fill="url(#ntRibbon)"
            opacity="0.96"
          />
          <path
            d="M21.5 27.8C28.2 26.9 34.7 28.7 41 33.4C46.2 37.2 49.7 41.6 51.6 46.7C50.4 49 48.8 50.9 46.8 52.5C44.8 47.9 41.6 44.1 37.1 40.9C31.9 37.2 26.9 35.1 22.1 34.6C20.8 32.5 20.6 30.2 21.5 27.8Z"
            fill="#16142B"
          />
          <path
            d="M24.8 47.3C30.6 52.1 40.5 53.2 48.2 49.2"
            stroke="url(#ntOrbit)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="47.4" cy="49.6" r="2.4" fill="#5EEAD4"/>
          <circle cx="43.1" cy="51.2" r="1.7" fill="#A5B4FC" opacity="0.94"/>
          <path d="M45.7 11.8L47 15.2L50.4 16.5L47 17.7L45.7 21.1L44.4 17.7L41 16.5L44.4 15.2L45.7 11.8Z" fill="#FFFFFF" opacity="0.98"/>
        </svg>
      </div>

      {withText && (
        <div style={{
          display:"flex",
          flexDirection:"column",
          alignItems:stacked?"center":"flex-start",
          gap:subtitle?4:0,
        }}>
          <div style={{
            display:"flex",
            alignItems:"baseline",
            gap:0,
            fontWeight:900,
            letterSpacing:-1,
            fontSize:resolvedTitleSize,
            lineHeight:1,
            fontFamily:"'DM Sans',sans-serif",
          }}>
            <span style={{color:t.text}}>Nutri</span>
            <span style={{
              background:"linear-gradient(135deg,#8b5cf6 8%,#7c6ff7 44%,#2dd4bf 100%)",
              WebkitBackgroundClip:"text",
              backgroundClip:"text",
              WebkitTextFillColor:"transparent",
              color:"transparent",
            }}>Track</span>
          </div>
          {subtitle && (
            <div style={{
              fontSize:resolvedSubtitleSize,
              fontWeight:600,
              color:t.muted,
              maxWidth:stacked?300:"none",
              lineHeight:1.45,
            }}>
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const AVATAR_OPTIONS = [
  { id:"nova", label:"Nova", vibe:"Space Runner", shell:["#ddd6fe","#8b5cf6","#312e81"], suit:["#60a5fa","#4f46e5"], skin:["#ffd9bf","#dd9b73"], hair:["#312e81","#0f172a"], accent:"#c4b5fd", shadow:"rgba(79,70,229,0.35)", accessory:"visor" },
  { id:"blaze", label:"Blaze", vibe:"Sprint Captain", shell:["#fecdd3","#fb7185","#9f1239"], suit:["#fb7185","#f97316"], skin:["#f7d4ba","#c98961"], hair:["#7c2d12","#431407"], accent:"#fdba74", shadow:"rgba(249,115,22,0.35)", accessory:"headband" },
  { id:"mint", label:"Mint", vibe:"Wellness Bloom", shell:["#bbf7d0","#34d399","#065f46"], suit:["#22c55e","#14b8a6"], skin:["#ffd8bd","#d69673"], hair:["#166534","#14532d"], accent:"#86efac", shadow:"rgba(16,185,129,0.3)", accessory:"leaf" },
  { id:"wave", label:"Wave", vibe:"Beat Coach", shell:["#bae6fd","#38bdf8","#1d4ed8"], suit:["#22d3ee","#2563eb"], skin:["#f4cfb2","#bf825f"], hair:["#1e293b","#020617"], accent:"#93c5fd", shadow:"rgba(37,99,235,0.32)", accessory:"headphones" },
  { id:"sol", label:"Sol", vibe:"Morning Lift", shell:["#fde68a","#f59e0b","#b45309"], suit:["#f59e0b","#ef4444"], skin:["#f8d9bc","#d39770"], hair:["#92400e","#7c2d12"], accent:"#fdba74", shadow:"rgba(245,158,11,0.34)", accessory:"cap" },
  { id:"pixel", label:"Pixel", vibe:"Smart Tracker", shell:["#a5f3fc","#06b6d4","#5b21b6"], suit:["#06b6d4","#7c3aed"], skin:["#ffd9c3","#cc916d"], hair:["#475569","#111827"], accent:"#67e8f9", shadow:"rgba(124,58,237,0.3)", accessory:"glasses" },
];

function getAvatarOption(avatarId) {
  return AVATAR_OPTIONS.find(option => option.id === avatarId) || AVATAR_OPTIONS[0];
}

function AvatarBadge({ avatarId, size=48, borderColor="rgba(255,255,255,0.28)", elevated=true }) {
  const option = getAvatarOption(avatarId);
  const px = (value) => Math.round(size * value);
  const line = Math.max(1, Math.round(size * 0.03));

  const accessory = (() => {
    switch (option.accessory) {
      case "visor":
        return <div style={{position:"absolute",left:px(0.24),top:px(0.37),width:px(0.52),height:px(0.12),borderRadius:999,background:`linear-gradient(90deg, rgba(255,255,255,0.2), ${option.accent}, rgba(255,255,255,0.45))`,boxShadow:`inset 0 1px 0 rgba(255,255,255,0.6), 0 ${px(0.02)}px ${px(0.08)}px rgba(15,23,42,0.18)`,opacity:0.95}}/>;
      case "headband":
        return (
          <>
            <div style={{position:"absolute",left:px(0.21),top:px(0.28),width:px(0.58),height:px(0.1),borderRadius:999,background:`linear-gradient(90deg, ${option.accent}, rgba(255,255,255,0.92), ${option.accent})`,boxShadow:`0 ${px(0.02)}px ${px(0.07)}px rgba(15,23,42,0.15)`}}/>
            <div style={{position:"absolute",right:px(0.2),top:px(0.3),width:px(0.09),height:px(0.15),borderRadius:"40% 60% 60% 40%",background:`linear-gradient(180deg, ${option.accent}, rgba(255,255,255,0.85))`,transform:"rotate(20deg)"}}/>
          </>
        );
      case "leaf":
        return (
          <>
            <div style={{position:"absolute",right:px(0.18),top:px(0.15),width:px(0.16),height:px(0.24),borderRadius:"70% 0 70% 0",background:"linear-gradient(180deg,#d9f99d,#22c55e)",transform:"rotate(24deg)",boxShadow:`0 ${px(0.03)}px ${px(0.08)}px rgba(34,197,94,0.28)`}}/>
            <div style={{position:"absolute",right:px(0.22),top:px(0.29),width:px(0.05),height:px(0.13),borderRadius:999,background:"rgba(21,128,61,0.8)",transform:"rotate(20deg)"}}/>
          </>
        );
      case "headphones":
        return (
          <>
            <div style={{position:"absolute",left:px(0.22),top:px(0.12),width:px(0.56),height:px(0.34),border:`${line}px solid ${option.accent}`,borderBottom:"none",borderRadius:`${px(0.28)}px ${px(0.28)}px 0 0`,opacity:0.95}}/>
            {[px(0.18), px(0.7)].map((left, index) => <div key={index} style={{position:"absolute",left,top:px(0.4),width:px(0.11),height:px(0.16),borderRadius:px(0.05),background:`linear-gradient(180deg, ${option.accent}, rgba(255,255,255,0.9))`,boxShadow:`0 ${px(0.03)}px ${px(0.08)}px rgba(15,23,42,0.2)`}}/>)}
          </>
        );
      case "cap":
        return (
          <>
            <div style={{position:"absolute",left:px(0.18),top:px(0.12),width:px(0.62),height:px(0.22),borderRadius:"60% 60% 32% 32%",background:`linear-gradient(180deg, ${option.accent}, ${option.suit[0]})`,boxShadow:`0 ${px(0.03)}px ${px(0.08)}px rgba(15,23,42,0.18)`}}/>
            <div style={{position:"absolute",left:px(0.41),top:px(0.27),width:px(0.26),height:px(0.07),borderRadius:999,background:`linear-gradient(90deg, ${option.suit[0]}, rgba(255,255,255,0.9))`,transform:"rotate(-8deg)"}}/>
          </>
        );
      case "glasses":
        return (
          <>
            {[px(0.28), px(0.53)].map((left, index) => <div key={index} style={{position:"absolute",left,top:px(0.39),width:px(0.14),height:px(0.11),border:`${line}px solid rgba(15,23,42,0.8)`,borderRadius:px(0.05),background:"rgba(255,255,255,0.15)"}}/>)}
            <div style={{position:"absolute",left:px(0.42),top:px(0.43),width:px(0.12),height:line,borderRadius:999,background:"rgba(15,23,42,0.8)"}}/>
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <div style={{position:"relative",width:size,height:size,borderRadius:px(0.32),overflow:"hidden",flexShrink:0,background:`radial-gradient(circle at 28% 18%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.28) 18%, transparent 36%), radial-gradient(circle at 78% 82%, ${option.accent}55 0%, transparent 38%), linear-gradient(155deg, ${option.shell[0]}, ${option.shell[1]} 52%, ${option.shell[2]})`,border:`${line}px solid ${borderColor}`,boxShadow:elevated?`0 ${px(0.16)}px ${px(0.34)}px ${option.shadow}, inset 0 1px 0 rgba(255,255,255,0.45)`:"inset 0 1px 0 rgba(255,255,255,0.3)",transform:"translateZ(0)"}}>
      <div style={{position:"absolute",inset:px(0.06),borderRadius:px(0.27),background:"linear-gradient(180deg, rgba(255,255,255,0.15), rgba(255,255,255,0.02))"}}/>
      <div style={{position:"absolute",left:px(0.18),right:px(0.18),bottom:px(0.07),height:px(0.3),borderRadius:`${px(0.18)}px ${px(0.18)}px ${px(0.1)}px ${px(0.1)}px`,background:`linear-gradient(180deg, ${option.suit[0]}, ${option.suit[1]})`,boxShadow:`inset 0 1px 0 rgba(255,255,255,0.3), 0 ${px(0.04)}px ${px(0.08)}px rgba(15,23,42,0.18)`}}/>
      <div style={{position:"absolute",left:px(0.23),top:px(0.21),width:px(0.54),height:px(0.54),borderRadius:"44% 44% 48% 48% / 38% 38% 52% 52%",background:`linear-gradient(180deg, ${option.skin[0]}, ${option.skin[1]})`,boxShadow:`inset 0 ${px(0.05)}px ${px(0.08)}px rgba(255,255,255,0.22), inset 0 -${px(0.08)}px ${px(0.14)}px rgba(120,78,52,0.18)`}}/>
      <div style={{position:"absolute",left:px(0.18),top:px(0.12),width:px(0.62),height:px(0.31),borderRadius:"58% 58% 40% 40% / 72% 72% 24% 24%",background:`linear-gradient(180deg, ${option.hair[0]}, ${option.hair[1]})`,boxShadow:`0 ${px(0.03)}px ${px(0.08)}px rgba(0,0,0,0.24)`}}/>
      <div style={{position:"absolute",left:px(0.18),top:px(0.29),width:px(0.1),height:px(0.18),borderRadius:"70% 0 55% 45%",background:`linear-gradient(180deg, ${option.hair[0]}, ${option.hair[1]})`}}/>
      <div style={{position:"absolute",right:px(0.18),top:px(0.29),width:px(0.1),height:px(0.18),borderRadius:"0 70% 45% 55%",background:`linear-gradient(180deg, ${option.hair[0]}, ${option.hair[1]})`}}/>
      {accessory}
      {[px(0.38), px(0.54)].map((left, index) => <div key={index} style={{position:"absolute",left,top:px(0.45),width:px(0.05),height:px(0.05),borderRadius:"50%",background:"#2b1913",boxShadow:"0 1px 0 rgba(255,255,255,0.2)"}}/>)}
      <div style={{position:"absolute",left:"50%",top:px(0.58),width:px(0.14),height:px(0.06),transform:"translateX(-50%)",borderBottom:`${line}px solid rgba(86,46,27,0.72)`,borderRadius:`0 0 ${px(0.1)}px ${px(0.1)}px`}}/>
    </div>
  );
}

// ─────────────────────────────────────────────
// CIRCULAR PROGRESS
// ─────────────────────────────────────────────
function CircleProgress({val, max, size=160, sw=14, valueLabel, subLabel="of goal", tone="light"}) {
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const safeMax = Math.max(max || 0, 1);
  const r = (size - sw) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(Math.max(val / safeMax, 0), 1);
  const gradientId = `cpg-${tone}-${size}-${sw}`;
  const labelColor = tone === "light" ? "#f8fafc" : t.text;
  const subColor = tone === "light" ? "rgba(248,250,252,0.7)" : t.muted;
  const trackStroke = tone === "light" ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.08)";
  const coreBackground = tone === "light"
    ? "radial-gradient(circle at 30% 20%, rgba(255,255,255,0.18), transparent 42%), linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.02))"
    : `linear-gradient(180deg, ${t.card} 0%, ${t.card2} 100%)`;

  return (
    <div style={{position:"relative",width:size,height:size,display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
      <div
        style={{
          position:"absolute",
          inset:Math.round(size * 0.15),
          borderRadius:"50%",
          background:coreBackground,
          border: tone === "light" ? "1px solid rgba(255,255,255,0.12)" : `1px solid ${t.border}`,
          boxShadow: tone === "light" ? "inset 0 1px 0 rgba(255,255,255,0.16)" : "inset 0 1px 0 rgba(255,255,255,0.4)",
        }}
      />
      <svg width={size} height={size} style={{transform:"rotate(-90deg)"}}>
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f97316"/>
            <stop offset="48%" stopColor="#fb7185"/>
            <stop offset="100%" stopColor="#2dd4bf"/>
          </linearGradient>
        </defs>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={trackStroke} strokeWidth={sw}/>
        <circle
          cx={size/2}
          cy={size/2}
          r={r}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          style={{transition:prefersReducedMotion ? "none" : `stroke-dashoffset 720ms ${MOTION_EASE_SMOOTH}`}}
        />
      </svg>
      <div style={{position:"absolute",textAlign:"center",padding:"0 18px"}}>
        <div style={{fontSize:Math.max(24, Math.round(size * 0.18)),fontWeight:900,color:labelColor,fontFamily:"'Manrope','DM Sans',sans-serif",letterSpacing:-1.3}}>
          {valueLabel || `${Math.round(pct * 100)}%`}
        </div>
        <div style={{fontSize:11,color:subColor,marginTop:4,fontWeight:700,letterSpacing:0.35,textTransform:"uppercase"}}>
          {subLabel}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// MACRO BAR
// ─────────────────────────────────────────────
function MacroBar({label, val, max, color}) {
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const pct = Math.min((val/max)*100, 100);
  return (
    <div style={{marginBottom:14}}>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
        <span style={{fontSize:13,fontWeight:600,color:t.text}}>{label}</span>
        <span style={{fontSize:12,color:t.muted}}>{val}g / {max}g</span>
      </div>
      <div style={{height:8,background:t.border,borderRadius:999,overflow:"hidden"}}>
        <div
          style={{
            height:"100%",
            width:"100%",
            background:color,
            borderRadius:999,
            transform:`scaleX(${pct / 100})`,
            transformOrigin:"left center",
            transition:prefersReducedMotion ? "none" : `transform 720ms ${MOTION_EASE_SMOOTH}`,
          }}
        />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// STAT CARD
// ─────────────────────────────────────────────
function StatCard({title, value, unit, icon, accent, trend, sub, progress, delay=0}) {
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const animatedValue = useAnimatedNumber(typeof value === "number" ? value : 0, 560);
  const pct = progress === undefined ? null : Math.max(0, Math.min(progress, 1)) * 100;

  return (
    <div
      style={{
        position:"relative",
        overflow:"hidden",
        background:`linear-gradient(180deg, ${t.card} 0%, ${t.card2} 100%)`,
        borderRadius:24,
        padding:"22px 20px 18px",
        border:`1px solid ${t.border}`,
        transition:"transform 0.2s, box-shadow 0.2s, border-color 0.2s",
        boxShadow:"0 16px 38px rgba(15,23,42,0.08)",
        cursor:"default",
        animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 520, delay),
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "translateY(-4px)";
        e.currentTarget.style.boxShadow = "0 24px 56px rgba(15,23,42,0.14)";
        e.currentTarget.style.borderColor = `${accent}55`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "0 16px 38px rgba(15,23,42,0.08)";
        e.currentTarget.style.borderColor = t.border;
      }}
    >
      <div style={{position:"absolute",top:-54,right:-24,width:130,height:130,borderRadius:"50%",background:`radial-gradient(circle, ${accent}22 0%, transparent 68%)`}}/>
      <div style={{position:"relative"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12}}>
          <div>
            <div style={{fontSize:11,fontWeight:800,color:t.muted,textTransform:"uppercase",letterSpacing:1.1}}>{title}</div>
            <div style={{fontSize:34,fontWeight:900,color:t.text,marginTop:8,fontFamily:"'Manrope','DM Sans',sans-serif",letterSpacing:-1.5}}>
              {typeof value === "number" ? animatedValue : value}
              <span style={{fontSize:15,fontWeight:700,color:t.muted,marginLeft:6}}>{unit}</span>
            </div>
            {sub && <div style={{fontSize:12,color:t.muted,marginTop:6,lineHeight:1.45}}>{sub}</div>}
          </div>
          <div style={{
            width:50,
            height:50,
            borderRadius:16,
            background:`linear-gradient(180deg, ${accent}20 0%, ${accent}10 100%)`,
            border:`1px solid ${accent}25`,
            display:"flex",
            alignItems:"center",
            justifyContent:"center",
            boxShadow:`inset 0 1px 0 rgba(255,255,255,0.32), 0 14px 26px ${accent}18`,
            flexShrink:0,
          }}>
            {icon}
          </div>
        </div>

        {pct !== null && (
          <div style={{marginTop:16}}>
            <div style={{height:6,borderRadius:999,background:"rgba(15,23,42,0.08)",overflow:"hidden"}}>
              <div style={{height:"100%",width:`${pct}%`,borderRadius:999,background:`linear-gradient(90deg, ${accent} 0%, ${accent}bb 100%)`,transition:"width 0.8s cubic-bezier(.16,1,.3,1)"}}/>
            </div>
          </div>
        )}

        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:14,gap:10,flexWrap:"wrap"}}>
          {trend !== undefined ? (
            <div style={{display:"flex",alignItems:"center",gap:4,fontSize:12,color:trend>=0?"#10b981":"#ef4444",fontWeight:700}}>
              {trend>=0?<ArrowUp size={12}/>:<ArrowDown size={12}/>}
              {Math.abs(trend)}% vs yesterday
            </div>
          ) : (
            <div style={{fontSize:12,color:t.muted,fontWeight:700}}>Live today</div>
          )}
          {pct !== null && (
            <div style={{fontSize:12,color:t.text,fontWeight:800}}>
              {Math.round(pct)}% of target
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// NAV
// ─────────────────────────────────────────────
const NAV = [
  {id:"dashboard",    label:"Dashboard", icon:Home},
  {id:"food-search",  label:"Search",    icon:Search},
  {id:"meal-tracker", label:"Meals",     icon:Utensils},
  {id:"gut-garden",   label:"Gut Garden",icon:Leaf},
  {id:"coach",        label:"Coach",     icon:MessageCircle},
  {id:"exercise",     label:"Exercise",  icon:Dumbbell},
  {id:"history",      label:"History",   icon:Calendar},
  {id:"profile",      label:"Profile",   icon:User},
];

const SIDEBAR_WIDTH = 240;
const MOBILE_NAV_HEIGHT = 84;
const DESKTOP_BREAKPOINT = 1024;

function useDesktopLayout() {
  const getIsDesktop = () => {
    if (typeof window === "undefined") return false;
    return window.innerWidth >= DESKTOP_BREAKPOINT;
  };

  const [isDesktop, setIsDesktop] = useState(getIsDesktop);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const media = window.matchMedia(`(min-width: ${DESKTOP_BREAKPOINT}px)`);
    const syncLayout = (event) => setIsDesktop(event.matches);
    setIsDesktop(media.matches);

    if (media.addEventListener) {
      media.addEventListener("change", syncLayout);
      return () => media.removeEventListener("change", syncLayout);
    }

    media.addListener(syncLayout);
    return () => media.removeListener(syncLayout);
  }, []);

  return isDesktop;
}

function Sidebar() {
  const {dark,setDark,page,setPage,user,logout} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  return (
    <div style={{
      display:"flex",flexDirection:"column",width:SIDEBAR_WIDTH,height:"100vh",
      position:"fixed",left:0,top:0,zIndex:40,
      background:t.card, borderRight:`1px solid ${t.border}`,
      fontFamily:"'DM Sans',sans-serif",
      animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420),
    }}>
      {/* Logo */}
      <div style={{padding:"28px 24px 20px",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 40)}}>
        <NutriTrackLogo
          size={46}
          titleSize={18}
          subtitleSize={11}
          subtitle="Nutrition + AI Coach"
        />
      </div>

      {/* User pill */}
      <div style={{margin:"0 16px 20px",padding:"14px 16px",background:t.card2,borderRadius:16,border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 90)}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <AvatarBadge avatarId={user.avatarId} size={36} borderColor="rgba(255,255,255,0.2)"/>
          <div style={{minWidth:0}}>
            <div style={{fontWeight:700,fontSize:13,color:t.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user.name}</div>
            <div style={{fontSize:11,color:t.muted,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{user.email}</div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{flex:1,padding:"0 12px",display:"flex",flexDirection:"column",gap:4}}>
        {NAV.map((n, index)=>{
          const Icon=n.icon, active=page===n.id;
          return (
            <button key={n.id} onClick={()=>setPage(n.id)} style={{
              display:"flex",alignItems:"center",gap:12,padding:"11px 14px",
              borderRadius:14,border:"none",cursor:"pointer",width:"100%",textAlign:"left",
              fontFamily:"'DM Sans',sans-serif",fontWeight:600,fontSize:13,
              transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
              background: active ? t.grad : "transparent",
              color: active ? "#fff" : t.muted,
              boxShadow: active ? "0 8px 24px rgba(124,111,247,0.35)" : "none",
              animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 120 + index * 40),
            }}
            onMouseEnter={e=>{ 
              if(!active){
                e.currentTarget.style.background=t.glass;
                e.currentTarget.style.color=t.text;
                e.currentTarget.style.transform="translateX(4px)";
              }
            }}
            onMouseLeave={e=>{
              if(!active){
                e.currentTarget.style.background="transparent";
                e.currentTarget.style.color=t.muted;
                e.currentTarget.style.transform="translateX(0)";
              }
            }}>
              <Icon size={17}/>{n.label}
              {active && <ChevronRight size={13} style={{marginLeft:"auto"}}/>}
            </button>
          );
        })}
      </nav>

      {/* Bottom */}
      <div style={{padding:"12px 12px 24px",display:"flex",flexDirection:"column",gap:4}}>
        <button onClick={()=>setDark(!dark)} style={{
          display:"flex",alignItems:"center",gap:12,padding:"11px 14px",
          borderRadius:14,border:"none",cursor:"pointer",width:"100%",textAlign:"left",
          background:"transparent",color:t.muted,fontFamily:"'DM Sans',sans-serif",fontWeight:600,fontSize:13,
          transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}`,
          animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 320),
        }}
        onMouseEnter={e=>{e.currentTarget.style.background=t.glass;e.currentTarget.style.color=t.text;e.currentTarget.style.transform="translateX(4px)";}}
        onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.color=t.muted;e.currentTarget.style.transform="translateX(0)";}}>
          {dark?<Sun size={17}/>:<Moon size={17}/>}{dark?"Light Mode":"Dark Mode"}
        </button>
        <button onClick={logout} style={{
          display:"flex",alignItems:"center",gap:12,padding:"11px 14px",
          borderRadius:14,border:"none",cursor:"pointer",width:"100%",textAlign:"left",
          background:"transparent",color:"#ef4444",fontFamily:"'DM Sans',sans-serif",fontWeight:600,fontSize:13,
          transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}`,
          animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 360),
        }}
        onMouseEnter={e=>{e.currentTarget.style.background="rgba(239,68,68,0.1)";e.currentTarget.style.transform="translateX(4px)";}}
        onMouseLeave={e=>{e.currentTarget.style.background="transparent";e.currentTarget.style.transform="translateX(0)";}}>
          <LogOut size={17}/>Logout
        </button>
      </div>
    </div>
  );
}

function MobileNav() {
  const {page,setPage} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  return (
    <div style={{
      position:"fixed",bottom:0,left:0,right:0,zIndex:40,
      background:t.card, borderTop:`1px solid ${t.border}`,
      display:"flex",padding:"8px 0 12px",
      backdropFilter:"blur(20px)",fontFamily:"'DM Sans',sans-serif",
      animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 380),
    }}>
      {NAV.map((n, index)=>{
        const Icon=n.icon, active=page===n.id;
        return (
          <button key={n.id} onClick={()=>setPage(n.id)} style={{
            flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4,
            border:"none",background:"transparent",cursor:"pointer",padding:"6px 0",
            color:active?"#7c6ff7":t.muted,
            transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}`,
            animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 300, index * 35),
          }}>
            <div style={{
              padding:"6px",borderRadius:12,
              background:active?"rgba(124,111,247,0.15)":"transparent",
              transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
              transform:active?"translateY(-1px) scale(1.04)":"translateY(0) scale(1)",
              boxShadow:active?"0 10px 20px rgba(124,111,247,0.16)":"none",
            }}>
              <Icon size={20}/>
            </div>
            <span style={{fontSize:10,fontWeight:700,letterSpacing:0.3}}>{n.label}</span>
            <span style={{
              width:active?18:6,
              height:3,
              borderRadius:99,
              background:active?"#7c6ff7":"transparent",
              transition:prefersReducedMotion ? "none" : `width 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}`,
            }}/>
          </button>
        );
      })}
    </div>
  );
}

function TopBar({title, action, subtitle, icon}) {
  const {dark,setDark,user} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const today = new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
  return (
    <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",marginBottom:4,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420)}}>
      <div style={{display:"flex",alignItems:"flex-start",gap:12}}>
        {icon && (
          <div style={{
            width:42,
            height:42,
            borderRadius:14,
            background:"rgba(124,111,247,0.1)",
            display:"flex",
            alignItems:"center",
            justifyContent:"center",
            boxShadow:"0 10px 24px rgba(124,111,247,0.12)",
          }}>
            {icon}
          </div>
        )}
        <div>
          <h1 style={{fontSize:26,fontWeight:800,color:t.text,margin:0,letterSpacing:-0.8,fontFamily:"'DM Sans',sans-serif"}}>{title}</h1>
          <p style={{fontSize:12,color:t.muted,margin:"4px 0 0",fontWeight:500}}>{subtitle || today}</p>
        </div>
      </div>
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        {action}
        <button onClick={()=>setDark(!dark)} style={{
          width:38,height:38,borderRadius:12,border:`1px solid ${t.border}`,
          background:t.card2,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:t.muted,
          transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, border-color 180ms ${MOTION_EASE_GENTLE}`,
        }}>
          {dark?<Sun size={17} color="#f59e0b"/>:<Moon size={17}/>}
        </button>
        <AvatarBadge avatarId={user.avatarId} size={38} borderColor="rgba(255,255,255,0.22)"/>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// ADD FOOD MODAL
// ─────────────────────────────────────────────
function AddFoodModal({food, onClose, defaultMeal}) {
  const {addFood} = useApp();
  const t = useTheme();
  const { isClosing, requestClose, prefersReducedMotion } = useModalDismiss(onClose, 220);
  const macrosKnown = food.hasCompleteMacros !== false;
  const macrosEstimated = food.macrosEstimated === true;
  const isRecipeImport = isRecipeImportFood(food);
  const isAiScanFood = food.source === "ai-scan";
  const isServingBased = /serv/i.test(String(food.unit || ""));
  const qtyStep = isServingBased ? 1 : food.unit === "ml" ? 50 : 10;
  const qtyMin = isServingBased ? 1 : 1;
  const [qty, setQty] = useState(food.srv||100);
  const [meal, setMeal] = useState(defaultMeal||"breakfast");
  const r = qty/(food.srv||100);
  const calc = {
    cal:Math.round((food.cal||0)*r),
    pro:Math.round(((food.pro||0)*r)*10)/10,
    carb:Math.round(((food.carb||0)*r)*10)/10,
    fat:Math.round(((food.fat||0)*r)*10)/10
  };
  return (
    <div style={{
      position:"fixed",inset:0,zIndex:50,display:"flex",alignItems:"flex-end",justifyContent:"center",padding:16,
      background:"rgba(0,0,0,0.7)",backdropFilter:"blur(8px)",
      animation: prefersReducedMotion ? "none" : `${isClosing ? "modalFadeOut" : "modalFadeIn"} 220ms ${MOTION_EASE_GENTLE} both`,
    }}
      onClick={e=>{if(e.target===e.currentTarget)requestClose();}}>
      <div style={{
        background:t.card,borderRadius:28,width:"100%",maxWidth:460,padding:28,fontFamily:"'DM Sans',sans-serif",
        animation: prefersReducedMotion ? "none" : `${isClosing ? "modalSheetOut" : "modalSheetIn"} 260ms ${MOTION_EASE_SMOOTH} both`,
      }}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:24}}>
          <div>
            <div style={{fontSize:21,fontWeight:800,color:t.text}}>{food.name}</div>
            <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginTop:6}}>
              <span style={{fontSize:11,fontWeight:700,color:"#7c6ff7",background:"rgba(124,111,247,0.12)",padding:"3px 10px",borderRadius:99,display:"inline-block"}}>{food.cat}</span>
              {isRecipeImport && <span style={{fontSize:11,fontWeight:700,color:"#f97316",background:"rgba(249,115,22,0.12)",padding:"3px 10px",borderRadius:99,display:"inline-block"}}>Imported Recipe</span>}
              {!macrosKnown && <span style={{fontSize:11,fontWeight:700,color:"#f59e0b",background:"rgba(245,158,11,0.12)",padding:"3px 10px",borderRadius:99,display:"inline-block"}}>Calories only</span>}
              {macrosEstimated && <span style={{fontSize:11,fontWeight:700,color:"#0ea5e9",background:"rgba(14,165,233,0.12)",padding:"3px 10px",borderRadius:99,display:"inline-block"}}>Estimated macros</span>}
            </div>
          </div>
          <button onClick={requestClose} style={{width:34,height:34,borderRadius:11,border:`1px solid ${t.border}`,background:t.card2,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:t.muted}}>
            <X size={16}/>
          </button>
        </div>

        {!macrosKnown && (
          <div style={{background:"rgba(245,158,11,0.08)",border:`1px solid rgba(245,158,11,0.25)`,borderRadius:16,padding:"12px 14px",fontSize:12,color:t.text,marginBottom:18}}>
            This food came from the live reference database. Calories are accurate, but protein, carbs, and fat are not available yet.
          </div>
        )}
        {macrosEstimated && (
          <div style={{background:"rgba(14,165,233,0.08)",border:`1px solid rgba(14,165,233,0.24)`,borderRadius:16,padding:"12px 14px",fontSize:12,color:t.text,marginBottom:18}}>
            {isRecipeImport
              ? "This recipe was imported from a website. Per-serving macros are estimated from the scraped ingredients and serving count, so treat them as a smart coaching estimate."
              : isAiScanFood
                ? food.scanMatchedFoodName
                  ? `This AI scan was matched with ${food.scanMatchedFoodName} in your nutrition database, then scaled to the visible portion in the photo.`
                  : "This item came from an AI food scan and uses a model-based nutrition estimate for the visible portion."
                : "This MongoDB food includes an estimated macro breakdown based on its category and calorie density. Use it as a smart reference, not a lab-verified nutrition label."}
          </div>
        )}

        {/* Qty */}
        <div style={{marginBottom:20}}>
          <label style={{fontSize:13,fontWeight:600,color:t.muted,display:"block",marginBottom:8}}>Quantity ({food.unit})</label>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <button onClick={()=>setQty(q=>Math.max(qtyMin, +(q-qtyStep).toFixed(2)))} style={{width:42,height:42,borderRadius:13,border:`1px solid ${t.border}`,background:t.card2,fontSize:20,fontWeight:700,color:t.text,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>−</button>
            <input type="number" value={qty} min={qtyMin} step={qtyStep} onChange={e=>setQty(Number(e.target.value) || qtyMin)} style={{flex:1,textAlign:"center",fontSize:22,fontWeight:800,background:t.card2,border:`1px solid ${t.border}`,borderRadius:13,padding:"10px",color:t.text,outline:"none",fontFamily:"'DM Sans',sans-serif"}}/>
            <button onClick={()=>setQty(q=>+(q+qtyStep).toFixed(2))} style={{width:42,height:42,borderRadius:13,border:`1px solid ${t.border}`,background:t.card2,fontSize:20,fontWeight:700,color:t.text,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
          </div>
        </div>

        {/* Meal Select */}
        <div style={{marginBottom:20}}>
          <label style={{fontSize:13,fontWeight:600,color:t.muted,display:"block",marginBottom:8}}>Add to Meal</label>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:8}}>
            {["breakfast","lunch","dinner","snacks"].map(m=>(
              <button key={m} onClick={()=>setMeal(m)} style={{
                padding:"8px 4px",borderRadius:12,border:`2px solid ${meal===m?"#7c6ff7":t.border}`,
                background:meal===m?"rgba(124,111,247,0.12)":t.card2,
                fontSize:11,fontWeight:700,color:meal===m?"#7c6ff7":t.muted,cursor:"pointer",
                textTransform:"capitalize",fontFamily:"'DM Sans',sans-serif",transition:"all 0.15s",
              }}>{m}</button>
            ))}
          </div>
        </div>

        {/* Macros preview */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:8,marginBottom:24}}>
          {[{l:"Cal",v:calc.cal,c:"#f59e0b"},{l:"Pro",v:`${calc.pro}g`,c:"#6366f1"},{l:"Carb",v:`${calc.carb}g`,c:"#10b981"},{l:"Fat",v:`${calc.fat}g`,c:"#f97316"}].map(m=>(
            <div key={m.l} style={{background:t.card2,borderRadius:14,padding:"12px 8px",textAlign:"center",border:`1px solid ${t.border}`}}>
              <div style={{fontSize:17,fontWeight:800,color:m.c}}>{m.v}</div>
              <div style={{fontSize:11,color:t.muted,marginTop:2}}>{m.l}</div>
            </div>
          ))}
        </div>

        <button onClick={()=>{addFood(meal,food,qty);requestClose();}} style={{
          width:"100%",padding:"16px",borderRadius:18,border:"none",
          background:t.grad,color:"#fff",fontSize:15,fontWeight:800,cursor:"pointer",
          fontFamily:"'DM Sans',sans-serif",letterSpacing:-0.3,
          boxShadow:"0 8px 24px rgba(124,111,247,0.4)",transition:`opacity 180ms ${MOTION_EASE_GENTLE}, transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
        }}
        onMouseEnter={e=>{e.currentTarget.style.opacity="0.94";e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 14px 30px rgba(124,111,247,0.32)";}}
        onMouseLeave={e=>{e.currentTarget.style.opacity="1";e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.boxShadow="0 8px 24px rgba(124,111,247,0.4)";}}>
          Add to {meal.charAt(0).toUpperCase()+meal.slice(1)}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// AI FOOD SCANNER
// ─────────────────────────────────────────────
function AIModal({onClose, onResult}) {
  const { foods, referenceDbStatus } = useApp();
  const t = useTheme();
  const { isClosing, requestClose, prefersReducedMotion } = useModalDismiss(onClose, 220);
  const [img, setImg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const fileRef = useRef();
  const animatedScanCalories = useAnimatedNumber(result?.cal || 0, 620);

  const analyze = async (dataUrl) => {
    setLoading(true);
    setErrorMsg("");
    setResult(null);
    try {
      const text = await aiCall([{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: dataUrl.split(",")[1] } },
          { type: "text", text: `You are helping a calorie tracking app identify food from a photo.
Return ONLY one strict JSON object with no markdown and no extra text:
{"name":"food name","confidence":84,"serving":180,"unit":"g","cal":320,"pro":14,"carb":28,"fat":17,"desc":"brief one-line description","score":7,"visibleItems":["item 1","item 2"],"matchHints":["keyword 1","keyword 2"]}

Rules:
- Identify the main food or dish a user would most likely log first.
- If multiple foods are visible, include the secondary ones in visibleItems.
- Estimate nutrition for the visible serving shown in the image.
- Use numeric values only for confidence, serving, cal, pro, carb, fat, and score.
- unit must be one of: g, ml, piece, bowl, plate, cup, serving.
- Be strong on Indian foods and mixed dishes.` }
        ]
      }], 900);
      const parsed = parseAiJsonObject(text);
      const matched = findBestScanFoodMatch(parsed, foods);
      setResult(buildAiScanFoodResult(parsed, matched));
    } catch(e) {
      console.error("AI scan error:", e);
      const message = String(e?.message || "");
      if (message.includes("SCAN_FILE_TOO_LARGE")) {
        setErrorMsg("That image is too large. Try a photo under 10 MB.");
      } else if (message.includes("SCAN_UNSUPPORTED_FILE")) {
        setErrorMsg("Please upload a JPG, PNG, or another standard image file.");
      } else if (message.includes("AI_SCAN_PARSE_FAILED")) {
        setErrorMsg("The AI response came back unclear. Try a closer photo with one main dish in focus.");
      } else if (/401|403/.test(message)) {
        setErrorMsg("Your session expired. Sign in again to use secure AI scanning.");
      } else if (/503/.test(message)) {
        setErrorMsg("AI scanning is not configured on the server yet.");
      } else if (/429/.test(message)) {
        setErrorMsg("The AI scan hit a rate limit. Wait a bit and try again.");
      } else {
        setErrorMsg("Could not analyze this image well. Try a brighter, closer photo with the food centered.");
      }
    }
    setLoading(false);
  };

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;

    try {
      const optimized = await optimizeImageForScan(f);
      setImg(optimized);
      await analyze(optimized);
    } catch (error) {
      console.error("Image prep error:", error);
      const message = String(error?.message || "");
      if (message.includes("SCAN_FILE_TOO_LARGE")) {
        setErrorMsg("That image is too large. Try a photo under 10 MB.");
      } else if (message.includes("SCAN_UNSUPPORTED_FILE")) {
        setErrorMsg("Please upload a valid image file.");
      } else {
        setErrorMsg("Could not prepare that image. Try another photo.");
      }
    }
  };

  const handleUploadClick = () => fileRef.current?.click();

  return (
    <div style={{
      position:"fixed",inset:0,zIndex:50,display:"flex",alignItems:"flex-end",justifyContent:"center",padding:16,
      background:"rgba(0,0,0,0.75)",backdropFilter:"blur(10px)",
      animation: prefersReducedMotion ? "none" : `${isClosing ? "modalFadeOut" : "modalFadeIn"} 220ms ${MOTION_EASE_GENTLE} both`,
    }}
      onClick={e=>{if(e.target===e.currentTarget)requestClose();}}>
      <div style={{
        background:t.card,borderRadius:28,width:"100%",maxWidth:460,padding:28,fontFamily:"'DM Sans',sans-serif",
        animation: prefersReducedMotion ? "none" : `${isClosing ? "modalSheetOut" : "modalSheetIn"} 260ms ${MOTION_EASE_SMOOTH} both`,
      }}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <div style={{width:38,height:38,borderRadius:12,background:"linear-gradient(135deg,#a855f7,#ec4899)",display:"flex",alignItems:"center",justifyContent:"center"}}>
              <Brain size={18} color="#fff"/>
            </div>
            <div>
              <div style={{fontSize:19,fontWeight:800,color:t.text}}>AI Food Scanner</div>
              <div style={{fontSize:12,color:t.muted}}>Upload a food photo for a smarter nutrition estimate</div>
            </div>
          </div>
          <button onClick={requestClose} style={{width:34,height:34,borderRadius:11,border:`1px solid ${t.border}`,background:t.card2,display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",color:t.muted}}><X size={16}/></button>
        </div>

        <div style={{marginTop:20,background:t.card2,border:`1px solid ${t.border}`,borderRadius:18,padding:"14px 16px"}}>
          <div style={{fontSize:13,fontWeight:700,color:t.text}}>Secure server-side AI scan</div>
          <div style={{fontSize:11,color:t.muted,marginTop:4,lineHeight:1.6}}>
            Food photos are analyzed through your signed-in NutriTrack account. The model key stays on the backend instead of in the browser.
          </div>
        </div>

        <div onClick={handleUploadClick} style={{
          border:`2px dashed ${img?"#7c6ff7":t.border}`,borderRadius:20,
          padding:img?0:"40px 20px",textAlign:"center",cursor:"pointer",marginTop:20,
          transition:`border-color 180ms ${MOTION_EASE_GENTLE}, transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,overflow:"hidden",
          transform:loading && img && !prefersReducedMotion ? "scale(0.985)" : "scale(1)",
          boxShadow:loading && img ? "0 18px 34px rgba(124,111,247,0.16)" : "none",
          position:"relative",
        }}>
          {img ? (
            <>
              <img src={img} alt="food" style={{
                width:"100%",height:200,objectFit:"cover",
                filter:loading ? "blur(2px) saturate(0.92)" : "blur(0) saturate(1)",
                transform:loading ? "scale(1.02)" : "scale(1)",
                transition:`filter 260ms ${MOTION_EASE_GENTLE}, transform 260ms ${MOTION_EASE_GENTLE}`,
              }}/>
              {loading && !prefersReducedMotion && (
                <>
                  <div style={{position:"absolute",inset:0,background:"linear-gradient(180deg, rgba(11,18,32,0.16), rgba(11,18,32,0.26))"}}/>
                  <div style={{
                    position:"absolute",top:0,bottom:0,left:"-38%",width:"34%",
                    background:"linear-gradient(90deg, transparent, rgba(255,255,255,0.32), transparent)",
                    animation:`scanSweep 1.4s ${MOTION_EASE_GENTLE} infinite`,
                    transform:"skewX(-18deg)",
                  }}/>
                </>
              )}
            </>
          ) : (
            <>
              <div style={{width:64,height:64,borderRadius:20,background:"rgba(124,111,247,0.12)",display:"flex",alignItems:"center",justifyContent:"center",margin:"0 auto 16px"}}>
                <Camera size={28} color="#7c6ff7"/>
              </div>
              <div style={{fontWeight:700,color:t.text,fontSize:15}}>Tap to upload food photo</div>
              <div style={{color:t.muted,fontSize:12,marginTop:4}}>JPG or PNG up to 10MB. We auto-optimize before scanning.</div>
            </>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}} onChange={handleFile}/>

        <div style={{marginTop:12,display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
          <div style={{fontSize:11,color:t.muted}}>
            {referenceDbStatus === "ready"
              ? "Nutrition will be grounded against your live food database when possible."
              : "If the live database is unavailable, the scan will fall back to an AI estimate."}
          </div>
          <div style={{fontSize:11,fontWeight:700,color:referenceDbStatus === "ready" ? "#10b981" : "#94a3b8"}}>
            {referenceDbStatus === "ready" ? "DB match ready" : "AI-only fallback"}
          </div>
        </div>

        {loading && (
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:14,padding:"28px 0"}}>
            <div style={{width:24,height:24,borderRadius:"50%",background:"linear-gradient(135deg,#7c6ff7,#ec4899)",boxShadow:"0 0 0 0 rgba(124,111,247,0.24)",animation:prefersReducedMotion ? "none" : `softPulse 1.2s ${MOTION_EASE_GENTLE} infinite`}}/>
            <div>
              <div style={{fontWeight:700,color:t.text}}>AI is reading the plate...</div>
              <div style={{fontSize:12,color:t.muted,marginTop:2}}>Identifying the dish, portion, and best nutrition match</div>
            </div>
          </div>
        )}

        {result && !loading && (
          <div style={{marginTop:20}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:16}}>
              <div>
                <div style={{fontSize:19,fontWeight:800,color:t.text}}>{result.name}</div>
                <div style={{display:"flex",gap:4,marginTop:6}}>
                  {Array.from({length:5}).map((_,i)=>(
                    <Star key={i} size={13} style={{fill:i<Math.round((result.score||5)/2)?"#f59e0b":"transparent",color:i<Math.round((result.score||5)/2)?"#f59e0b":t.muted}}/>
                  ))}
                  <span style={{fontSize:11,color:t.muted,marginLeft:4}}>Health {result.score}/10</span>
                </div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontSize:30,fontWeight:800,color:"#f59e0b",fontFamily:"'DM Sans',sans-serif",display:"flex",alignItems:"center",justifyContent:"flex-end",gap:6}}>
                  <span style={{display:"inline-flex",animation:prefersReducedMotion ? "none" : `softPulse 1.7s ${MOTION_EASE_GENTLE} infinite`}}><Flame size={18} color="#f97316"/></span>
                  {animatedScanCalories}
                </div>
                <div style={{fontSize:11,color:t.muted}}>kcal/{result.srv}{result.unit}</div>
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:16}}>
              {[{l:"Protein",v:result.pro,c:"#6366f1"},{l:"Carbs",v:result.carb,c:"#10b981"},{l:"Fat",v:result.fat,c:"#f97316"}].map(m=>(
                <div key={m.l} style={{background:`${m.c}18`,borderRadius:14,padding:"12px",textAlign:"center"}}>
                  <div style={{fontSize:18,fontWeight:800,color:m.c}}>{m.v}g</div>
                  <div style={{fontSize:11,fontWeight:600,color:m.c}}>{m.l}</div>
                </div>
              ))}
            </div>
            {result.scanMatchedFoodName ? (
              <div style={{background:"rgba(16,185,129,0.08)",border:"1px solid rgba(16,185,129,0.24)",borderRadius:14,padding:"12px 14px",fontSize:12,color:t.text,marginBottom:12}}>
                Matched with <span style={{fontWeight:800,color:"#10b981"}}>{result.scanMatchedFoodName}</span> from your food database ({result.scanMatchScore}% match).
              </div>
            ) : (
              <div style={{background:"rgba(14,165,233,0.08)",border:"1px solid rgba(14,165,233,0.24)",borderRadius:14,padding:"12px 14px",fontSize:12,color:t.text,marginBottom:12}}>
                No close food-database match was found, so this is a direct AI estimate for the visible serving.
              </div>
            )}
            {result.desc && <div style={{background:t.card2,borderRadius:14,padding:"12px 14px",fontSize:13,color:t.muted,marginBottom:12}}>{result.desc}</div>}
            {result.visibleItems?.length > 0 && (
              <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
                {result.visibleItems.map((item) => (
                  <span key={item} style={{fontSize:11,fontWeight:700,color:"#7c6ff7",background:"rgba(124,111,247,0.12)",padding:"5px 10px",borderRadius:99}}>
                    {item}
                  </span>
                ))}
              </div>
            )}
            <div style={{fontSize:11,color:"#a855f7",marginBottom:16,display:"flex",alignItems:"center",gap:6}}>
              <Sparkles size={12}/> Scan confidence: {result.confidence}% · AI plus nutrition-database grounding
            </div>
            <button onClick={()=>{
              onResult(result);
              requestClose();
            }} style={{
              width:"100%",padding:"15px",borderRadius:18,border:"none",
              background:t.grad,color:"#fff",fontSize:15,fontWeight:800,cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",boxShadow:"0 8px 24px rgba(124,111,247,0.4)",
              transition:`transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, opacity 180ms ${MOTION_EASE_GENTLE}`,
            }}>Add to Meal Log</button>
          </div>
        )}
        {errorMsg && !loading && (
          <div style={{marginTop:20,background:"rgba(239,68,68,0.1)",borderRadius:16,padding:16,color:"#ef4444",fontSize:13,fontWeight:600}}>
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// AUTH PAGE
// ─────────────────────────────────────────────
// ── Auth field component defined OUTSIDE AuthPage to prevent remount on re-render ──
function AuthField({label, name, type="text", placeholder, value, onChange, error, showToggle, showPass, onTogglePass, t}) {
  return (
    <div style={{marginBottom:16}}>
      <label style={{display:"block",fontSize:13,fontWeight:700,color:t.muted,marginBottom:6,letterSpacing:0.3}}>{label}</label>
      <div style={{position:"relative"}}>
        <input
          type={(name==="pass"||name==="conf") ? (showPass?"text":"password") : type}
          value={value}
          onChange={e=>onChange(name, e.target.value)}
          placeholder={placeholder}
          autoComplete={name==="pass"||name==="conf"?"new-password":name==="email"?"email":"off"}
          style={{
            width:"100%", padding:"13px 44px 13px 16px", borderRadius:14,
            border:`2px solid ${error?"#ef4444":"rgba(124,111,247,0.25)"}`,
            background:t.card2, color:t.text, fontSize:14, fontWeight:500,
            outline:"none", fontFamily:"'DM Sans',sans-serif", boxSizing:"border-box",
            transition:"border-color 0.2s", caretColor:"#7c6ff7",
          }}
          onFocus={e=>{e.target.style.borderColor="#7c6ff7"; e.target.style.boxShadow="0 0 0 3px rgba(124,111,247,0.12)";}}
          onBlur={e=>{e.target.style.borderColor=error?"#ef4444":"rgba(124,111,247,0.25)"; e.target.style.boxShadow="none";}}
        />
        {showToggle && (
          <button type="button" onClick={onTogglePass} style={{position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",border:"none",background:"none",cursor:"pointer",color:t.muted,padding:0,display:"flex",alignItems:"center"}}>
            {showPass?<EyeOff size={16}/>:<Eye size={16}/>}
          </button>
        )}
      </div>
      {error && <div style={{color:"#ef4444",fontSize:12,marginTop:5,fontWeight:600,display:"flex",alignItems:"center",gap:4}}>⚠ {error}</div>}
    </div>
  );
}

function AuthSelectField({label, name, value, onChange, options, t}) {
  return (
    <div style={{marginBottom:16}}>
      <label style={{display:"block",fontSize:13,fontWeight:700,color:t.muted,marginBottom:6,letterSpacing:0.3}}>{label}</label>
      <select
        value={value}
        onChange={e=>onChange(name, e.target.value)}
        style={{
          width:"100%", padding:"13px 16px", borderRadius:14,
          border:"2px solid rgba(124,111,247,0.25)",
          background:t.card2, color:t.text, fontSize:14, fontWeight:500,
          outline:"none", fontFamily:"'DM Sans',sans-serif", boxSizing:"border-box",
          cursor:"pointer", appearance:"auto",
        }}
        onFocus={e=>{e.target.style.borderColor="#7c6ff7";}}
        onBlur={e=>{e.target.style.borderColor="rgba(124,111,247,0.25)";}}
      >
        {options.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </div>
  );
}

function AuthPage() {
  const {login, signup, authMode, setAuthMode} = useApp();
  const t = useTheme();

  // Step 1 fields
  const [form, setForm] = useState({name:"", email:"", pass:"", conf:""});
  // Step 2 profile fields
  const [profile, setProfile] = useState({age:"25", weight:"70", height:"170", gender:"male", activity:"moderate", goal:"maintain"});
  const [errs, setErrs] = useState({});
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1); // signup has 2 steps

  // Reset state when switching modes
  function switchMode(m) {
    setAuthMode(m);
    setErrs({});
    setStep(1);
    setForm({name:"", email:"", pass:"", conf:""});
  }

  function setField(name, val) { setForm(p=>({...p,[name]:val})); setErrs(p=>({...p,[name]:""})); }
  function setProfileField(name, val) { setProfile(p=>({...p,[name]:val})); }

  function validateStep1() {
    const e={};
    if(authMode==="signup" && !form.name.trim()) e.name="Full name is required";
    if(!form.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) e.email="Enter a valid email address";
    if(form.pass.length<8) e.pass="Password must be at least 8 characters";
    if(authMode==="signup" && form.pass!==form.conf) e.conf="Passwords do not match";
    setErrs(e);
    return Object.keys(e).length===0;
  }

  function validateProfileStep() {
    const age = Number(profile.age);
    const weight = Number(profile.weight);
    const height = Number(profile.height);

    if (!Number.isFinite(age) || age < 10 || age > 100) {
      return "Enter a valid age between 10 and 100.";
    }
    if (!Number.isFinite(weight) || weight < 20 || weight > 350) {
      return "Enter a valid weight between 20 and 350 kg.";
    }
    if (!Number.isFinite(height) || height < 100 || height > 260) {
      return "Enter a valid height between 100 and 260 cm.";
    }

    return "";
  }

  async function handleStep1() {
    if(!validateStep1()) return;
    setBusy(true);
    setErrs((prev) => ({ ...prev, form: "" }));
    try {
      if(authMode==="login") {
        await login({ email: form.email, password: form.pass });
      } else {
        setStep(2);
      }
    } catch (error) {
      setErrs((prev) => ({ ...prev, form: error.message || "Could not sign in right now." }));
    } finally {
      setBusy(false);
    }
  }

  async function handleStep2() {
    const profileError = validateProfileStep();
    if (profileError) {
      setErrs((prev) => ({ ...prev, form: profileError }));
      return;
    }

    setBusy(true);
    setErrs((prev) => ({ ...prev, form: "" }));
    try {
      await signup({
        name: form.name,
        email: form.email,
        password: form.pass,
        age: Number(profile.age),
        weight: Number(profile.weight),
        height: Number(profile.height),
        gender: profile.gender,
        activityLevel: profile.activity,
        goal: profile.goal,
      });
    } catch (error) {
      setErrs((prev) => ({ ...prev, form: error.message || "Could not create your account right now." }));
    } finally {
      setBusy(false);
    }
  }

  const cardStyle = {background:t.card, borderRadius:28, padding:32, border:`1px solid ${t.border}`, boxShadow:"0 24px 80px rgba(0,0,0,0.25)"};
  const submitBtnStyle = {
    width:"100%", padding:"15px", borderRadius:16, border:"none",
    background:"linear-gradient(135deg,#7c6ff7,#a78bfa)", color:"#fff", fontSize:15, fontWeight:800,
    cursor:busy?"wait":"pointer", fontFamily:"'DM Sans',sans-serif",
    display:"flex", alignItems:"center", justifyContent:"center", gap:10,
    boxShadow:"0 8px 24px rgba(124,111,247,0.4)", marginTop:8,
    transition:"opacity 0.2s, transform 0.15s", opacity: busy?0.7:1,
  };

  return (
    <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",padding:"20px 16px",background:t.bg,fontFamily:"'DM Sans',sans-serif"}}>
      {/* Decorative blobs */}
      <div style={{position:"fixed",top:-180,left:-180,width:520,height:520,borderRadius:"50%",background:"rgba(124,111,247,0.07)",pointerEvents:"none",zIndex:0}}/>
      <div style={{position:"fixed",bottom:-180,right:-180,width:460,height:460,borderRadius:"50%",background:"rgba(167,139,250,0.06)",pointerEvents:"none",zIndex:0}}/>
      <div style={{position:"fixed",top:"40%",right:"10%",width:200,height:200,borderRadius:"50%",background:"rgba(239,68,68,0.04)",pointerEvents:"none",zIndex:0}}/>

      <div style={{width:"100%",maxWidth:440,position:"relative",zIndex:1}}>
        {/* Logo */}
        <div style={{textAlign:"center",marginBottom:32}}>
          <NutriTrackLogo
            size={84}
            stacked
            titleSize={34}
            subtitleSize={14}
            subtitle="Nutrition + fitness guidance built around your goals"
          />
        </div>

        <div style={cardStyle}>
          {/* Mode Tabs */}
          <div style={{display:"flex",gap:4,background:t.card2,borderRadius:14,padding:4,marginBottom:24}}>
            {[{id:"login",label:"Sign In"},{id:"signup",label:"Sign Up"}].map(m=>(
              <button key={m.id} onClick={()=>switchMode(m.id)} style={{
                flex:1, padding:"11px", borderRadius:12, border:"none", cursor:"pointer",
                fontFamily:"'DM Sans',sans-serif", fontWeight:700, fontSize:14, transition:"all 0.2s",
                background:authMode===m.id?"#7c6ff7":"transparent",
                color:authMode===m.id?"#fff":t.muted,
                boxShadow:authMode===m.id?"0 4px 14px rgba(124,111,247,0.45)":"none",
              }}>{m.label}</button>
            ))}
          </div>

          {/* Step indicator for signup */}
          {authMode==="signup" && (
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:22}}>
              {[{n:1,l:"Account"},{n:2,l:"Profile"}].map((s,i)=>(
                <>
                  <div key={s.n} style={{display:"flex",alignItems:"center",gap:6}}>
                    <div style={{
                      width:28,height:28,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",
                      fontWeight:700,fontSize:13,
                      background: step>s.n?"#10b981":step===s.n?"#7c6ff7":t.card2,
                      color: step>=s.n?"#fff":t.muted,
                      border: step>=s.n?"none":`2px solid ${t.border}`,
                      transition:"all 0.3s",
                    }}>{step>s.n?<Check size={14}/>:s.n}</div>
                    <span style={{fontSize:12,fontWeight:600,color:step>=s.n?t.text:t.muted}}>{s.l}</span>
                  </div>
                  {i===0 && <div style={{flex:1,height:2,borderRadius:2,background:step>1?"#10b981":t.border,transition:"background 0.3s"}}/>}
                </>
              ))}
            </div>
          )}

          {/* ── STEP 1: Credentials ── */}
          {(authMode==="login" || step===1) && (
            <div>
              {authMode==="login" && (
                <div style={{marginBottom:20,textAlign:"center"}}>
                  <p style={{color:t.muted,fontSize:14,margin:0}}>Welcome back! Sign in to continue tracking.</p>
                </div>
              )}
              {authMode==="signup" && step===1 && (
                <div style={{marginBottom:20,textAlign:"center"}}>
                  <p style={{color:t.muted,fontSize:14,margin:0}}>Create your free account to get started.</p>
                </div>
              )}

              {authMode==="signup" && (
                <AuthField label="Full Name" name="name" placeholder="e.g. Arjun Sharma"
                  value={form.name} onChange={setField} error={errs.name} t={t}/>
              )}
              <AuthField label="Email Address" name="email" type="email" placeholder="you@example.com"
                value={form.email} onChange={setField} error={errs.email} t={t}/>
              <AuthField label="Password" name="pass" placeholder="Min. 8 characters"
                value={form.pass} onChange={setField} error={errs.pass}
                showToggle={true} showPass={showPass} onTogglePass={()=>setShowPass(p=>!p)} t={t}/>
              {authMode==="signup" && (
                <AuthField label="Confirm Password" name="conf" placeholder="Re-enter your password"
                  value={form.conf} onChange={setField} error={errs.conf}
                  showToggle={true} showPass={showPass} onTogglePass={()=>setShowPass(p=>!p)} t={t}/>
              )}

              {!!errs.form && (
                <div style={{marginTop:14,padding:"12px 14px",borderRadius:14,background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.2)",color:"#ef4444",fontSize:12,fontWeight:600}}>
                  {errs.form}
                </div>
              )}

              <button type="button" onClick={handleStep1} disabled={busy} style={submitBtnStyle}
                onMouseEnter={e=>{if(!busy){e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 12px 32px rgba(124,111,247,0.5)";}}}
                onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.boxShadow="0 8px 24px rgba(124,111,247,0.4)";}}>
                {busy?<><Loader2 size={18} style={{animation:"spin 1s linear infinite"}}/> Verifying…</>
                  : authMode==="login" ? "Sign In →" : "Next: Setup Profile →"}
              </button>

              {authMode==="login" && (
                <div style={{marginTop:18,padding:"12px 16px",background:"rgba(124,111,247,0.08)",borderRadius:12,border:"1px solid rgba(124,111,247,0.2)",textAlign:"center"}}>
                  <div style={{fontSize:12,color:"#7c6ff7",fontWeight:700,marginBottom:2}}>Secure backend auth</div>
                  <div style={{fontSize:12,color:t.muted}}>Use the email and password you registered with.</div>
                </div>
              )}

              {authMode==="signup" && (
                <p style={{textAlign:"center",fontSize:13,color:t.muted,marginTop:16}}>
                  Already have an account?{" "}
                  <button onClick={()=>switchMode("login")} style={{background:"none",border:"none",color:"#7c6ff7",fontWeight:700,cursor:"pointer",fontSize:13,padding:0}}>Sign In</button>
                </p>
              )}
              {authMode==="login" && (
                <p style={{textAlign:"center",fontSize:13,color:t.muted,marginTop:16}}>
                  New here?{" "}
                  <button onClick={()=>switchMode("signup")} style={{background:"none",border:"none",color:"#7c6ff7",fontWeight:700,cursor:"pointer",fontSize:13,padding:0}}>Create an account</button>
                </p>
              )}
            </div>
          )}

          {/* ── STEP 2: Profile Setup ── */}
          {authMode==="signup" && step===2 && (
            <div>
              <div style={{marginBottom:18,textAlign:"center"}}>
                <div style={{fontSize:28,marginBottom:6}}>🎯</div>
                <p style={{color:t.muted,fontSize:14,margin:0}}>Tell us about yourself so we can personalise your calorie goal.</p>
              </div>

              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:4}}>
                <div>
                  <label style={{display:"block",fontSize:13,fontWeight:700,color:t.muted,marginBottom:6}}>Age</label>
                  <input type="number" min="10" max="100" value={profile.age}
                    onChange={e=>setProfileField("age",e.target.value)}
                    style={{width:"100%",padding:"12px 14px",borderRadius:14,border:"2px solid rgba(124,111,247,0.25)",background:t.card2,color:t.text,fontSize:14,fontWeight:600,outline:"none",fontFamily:"'DM Sans',sans-serif",boxSizing:"border-box"}}
                    onFocus={e=>e.target.style.borderColor="#7c6ff7"} onBlur={e=>e.target.style.borderColor="rgba(124,111,247,0.25)"}/>
                </div>
                <div>
                  <label style={{display:"block",fontSize:13,fontWeight:700,color:t.muted,marginBottom:6}}>Weight (kg)</label>
                  <input type="number" min="30" max="250" value={profile.weight}
                    onChange={e=>setProfileField("weight",e.target.value)}
                    style={{width:"100%",padding:"12px 14px",borderRadius:14,border:"2px solid rgba(124,111,247,0.25)",background:t.card2,color:t.text,fontSize:14,fontWeight:600,outline:"none",fontFamily:"'DM Sans',sans-serif",boxSizing:"border-box"}}
                    onFocus={e=>e.target.style.borderColor="#7c6ff7"} onBlur={e=>e.target.style.borderColor="rgba(124,111,247,0.25)"}/>
                </div>
              </div>

              <div style={{marginBottom:4}}>
                <label style={{display:"block",fontSize:13,fontWeight:700,color:t.muted,marginBottom:6}}>Height (cm)</label>
                <input type="number" min="100" max="250" value={profile.height}
                  onChange={e=>setProfileField("height",e.target.value)}
                  style={{width:"100%",padding:"12px 14px",borderRadius:14,border:"2px solid rgba(124,111,247,0.25)",background:t.card2,color:t.text,fontSize:14,fontWeight:600,outline:"none",fontFamily:"'DM Sans',sans-serif",boxSizing:"border-box",marginBottom:16}}
                  onFocus={e=>e.target.style.borderColor="#7c6ff7"} onBlur={e=>e.target.style.borderColor="rgba(124,111,247,0.25)"}/>
              </div>

              <AuthSelectField label="Biological Sex" name="gender" value={profile.gender} onChange={setProfileField} t={t}
                options={[{v:"male",l:"Male"},{v:"female",l:"Female"}]}/>
              <AuthSelectField label="Activity Level" name="activity" value={profile.activity} onChange={setProfileField} t={t}
                options={[
                  {v:"sedentary",l:"Sedentary (desk job, no exercise)"},
                  {v:"light",l:"Light (1–3 days/week exercise)"},
                  {v:"moderate",l:"Moderate (3–5 days/week)"},
                  {v:"active",l:"Active (6–7 days/week)"},
                  {v:"veryActive",l:"Very Active (physical job + gym)"},
                ]}/>
              <AuthSelectField label="Your Primary Goal" name="goal" value={profile.goal} onChange={setProfileField} t={t}
                options={[
                  {v:"lose",l:"🔥 Lose Weight (caloric deficit)"},
                  {v:"maintain",l:"⚖️ Maintain Weight"},
                  {v:"gain",l:"💪 Build Muscle (caloric surplus)"},
                ]}/>

              {!!errs.form && (
                <div style={{marginBottom:14,padding:"12px 14px",borderRadius:14,background:"rgba(239,68,68,0.08)",border:"1px solid rgba(239,68,68,0.2)",color:"#ef4444",fontSize:12,fontWeight:600}}>
                  {errs.form}
                </div>
              )}

              <div style={{display:"flex",gap:10,marginTop:8}}>
                <button type="button" onClick={()=>setStep(1)} style={{
                  flex:"0 0 auto",padding:"14px 20px",borderRadius:14,border:`2px solid ${t.border}`,
                  background:"transparent",color:t.muted,fontWeight:700,fontSize:14,cursor:"pointer",
                  fontFamily:"'DM Sans',sans-serif",
                }}>← Back</button>
                <button type="button" onClick={handleStep2} disabled={busy} style={{...submitBtnStyle,flex:1,marginTop:0}}>
                  {busy?<><Loader2 size={18} style={{animation:"spin 1s linear infinite"}}/> Creating…</>:"🚀 Create Account"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// DASHBOARD
// ─────────────────────────────────────────────
function WhatToEatNextCard({ recommendation }) {
  const t = useTheme();
  const { addMealSuggestion, setPage } = useApp();

  if (!recommendation || !recommendation.options?.length) {
    return null;
  }

  const primary = recommendation.options[0];
  const alternatives = recommendation.options.slice(1);
  const accent = recommendation.remainingCalories <= 0
    ? "#f97316"
    : recommendation.strategy === "protein"
      ? "#6366f1"
      : recommendation.strategy === "grow"
        ? "#10b981"
        : "#7c6ff7";

  return (
    <div style={{
      background:t.card,
      borderRadius:26,
      padding:24,
      marginTop:16,
      border:`1px solid ${t.border}`,
      boxShadow:"0 18px 50px rgba(15,23,42,0.12)",
    }}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:16,flexWrap:"wrap",marginBottom:18}}>
        <div>
          <div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"7px 12px",borderRadius:999,background:`${accent}18`,color:accent,fontSize:11,fontWeight:800,letterSpacing:0.3,textTransform:"uppercase"}}>
            <Sparkles size={13}/> What To Eat Next
          </div>
          <div style={{fontSize:26,fontWeight:900,color:t.text,letterSpacing:-0.8,marginTop:12}}>
            {recommendation.headline}
          </div>
          <div style={{fontSize:13,color:t.muted,lineHeight:1.65,marginTop:8,maxWidth:620}}>
            {recommendation.reason}
          </div>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {[
            `${recommendation.mealLabel} next`,
            `Target ~${recommendation.targetCalories} kcal`,
            recommendation.remainingCalories > 0
              ? `${recommendation.remainingCalories} kcal left`
              : `${Math.abs(recommendation.remainingCalories)} kcal over`,
            `Protein left ${recommendation.macroLeft.protein}g`,
          ].map((chip) => (
            <div key={chip} style={{
              padding:"8px 12px",
              borderRadius:999,
              background:t.card2,
              border:`1px solid ${t.border}`,
              fontSize:12,
              fontWeight:700,
              color:t.text,
            }}>
              {chip}
            </div>
          ))}
        </div>
      </div>

      <div style={{
        borderRadius:24,
        padding:22,
        background:`linear-gradient(135deg, ${accent} 0%, ${recommendation.remainingCalories <= 0 ? "#fb7185" : "#a78bfa"} 100%)`,
        color:"#fff",
        boxShadow:`0 18px 42px ${accent}40`,
      }}>
        <div style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
          <div style={{flex:1,minWidth:240}}>
            <div style={{fontSize:12,fontWeight:800,opacity:0.76,letterSpacing:0.4,textTransform:"uppercase"}}>Best pick right now</div>
            <div style={{fontSize:28,fontWeight:900,letterSpacing:-1,marginTop:8}}>{primary.label}</div>
            <div style={{fontSize:13,opacity:0.82,lineHeight:1.6,marginTop:8,maxWidth:560}}>{primary.note}</div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(90px,1fr))",gap:10,minWidth:210}}>
            {[
              {label:"Calories", value:`${primary.totals.cal} kcal`},
              {label:"Protein", value:`${primary.totals.pro}g`},
              {label:"Carbs", value:`${primary.totals.carb}g`},
              {label:"Fat", value:`${primary.totals.fat}g`},
            ].map((metric) => (
              <div key={metric.label} style={{padding:"10px 12px",borderRadius:16,background:"rgba(255,255,255,0.14)",border:"1px solid rgba(255,255,255,0.18)"}}>
                <div style={{fontSize:11,opacity:0.72,fontWeight:700}}>{metric.label}</div>
                <div style={{fontSize:16,fontWeight:900,marginTop:4}}>{metric.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginTop:18}}>
          {primary.items.map((item) => (
            <div key={`${primary.id}-${item.name}`} style={{padding:"12px 14px",borderRadius:16,background:"rgba(255,255,255,0.12)",border:"1px solid rgba(255,255,255,0.16)"}}>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <span style={{fontSize:18}}>{item.emoji || "🍽️"}</span>
                <div style={{fontWeight:800,fontSize:14}}>{item.name}</div>
              </div>
              <div style={{fontSize:12,opacity:0.78,marginTop:6}}>
                {item.qty}{item.unit} · {item.cal} kcal · P:{item.pro}g
              </div>
            </div>
          ))}
        </div>

        <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:18}}>
          <button
            onClick={() => addMealSuggestion(primary, recommendation.mealType)}
            style={{
              border:"none",
              borderRadius:16,
              padding:"13px 18px",
              background:"#fff",
              color:accent,
              fontSize:14,
              fontWeight:800,
              cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",
              display:"flex",
              alignItems:"center",
              gap:8,
            }}
          >
            <Plus size={16}/> Add This {recommendation.mealLabel}
          </button>
          <button
            onClick={() => setPage("food-search")}
            style={{
              border:"1px solid rgba(255,255,255,0.22)",
              borderRadius:16,
              padding:"13px 18px",
              background:"rgba(255,255,255,0.08)",
              color:"#fff",
              fontSize:14,
              fontWeight:800,
              cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",
              display:"flex",
              alignItems:"center",
              gap:8,
            }}
          >
            <Apple size={16}/> Browse Foods <ChevronRight size={15}/>
          </button>
        </div>
      </div>

      {alternatives.length > 0 && (
        <div style={{marginTop:16}}>
          <div style={{fontSize:12,fontWeight:800,color:t.muted,letterSpacing:0.3,textTransform:"uppercase",marginBottom:10}}>
            More smart options
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:12}}>
            {alternatives.map((option) => (
              <div key={option.id} style={{padding:18,borderRadius:20,background:t.card2,border:`1px solid ${t.border}`}}>
                <div style={{fontSize:17,fontWeight:800,color:t.text}}>{option.label}</div>
                <div style={{fontSize:12,color:t.muted,lineHeight:1.6,marginTop:6}}>{option.note}</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:12}}>
                  {[
                    `${option.totals.cal} kcal`,
                    `P:${option.totals.pro}g`,
                    `C:${option.totals.carb}g`,
                    `F:${option.totals.fat}g`,
                  ].map((chip) => (
                    <span key={chip} style={{padding:"6px 9px",borderRadius:999,background:t.card,border:`1px solid ${t.border}`,fontSize:11,fontWeight:700,color:t.text}}>
                      {chip}
                    </span>
                  ))}
                </div>
                <div style={{fontSize:12,color:t.muted,marginTop:12,lineHeight:1.7}}>
                  {option.items.map((item) => `${item.emoji || "🍽️"} ${item.name}`).join(" + ")}
                </div>
                <button
                  onClick={() => addMealSuggestion(option, recommendation.mealType)}
                  style={{
                    marginTop:14,
                    width:"100%",
                    border:"none",
                    borderRadius:14,
                    padding:"12px 14px",
                    background:"rgba(124,111,247,0.12)",
                    color:"#7c6ff7",
                    fontSize:13,
                    fontWeight:800,
                    cursor:"pointer",
                    fontFamily:"'DM Sans',sans-serif",
                  }}
                >
                  Add This Instead
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CheatMealCheckInCard() {
  const t = useTheme();
  const { cheatMealCheckIn, updateCheatMealCheckIn, resetCheatMealCheckIn } = useApp();

  return (
    <div style={{
      background:t.card,
      borderRadius:26,
      padding:24,
      marginTop:16,
      border:`1px solid ${t.border}`,
      boxShadow:"0 18px 50px rgba(15,23,42,0.12)",
    }}>
      <div style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
        <div>
          <div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"7px 12px",borderRadius:999,background:"rgba(239,68,68,0.1)",color:"#ef4444",fontSize:11,fontWeight:800,letterSpacing:0.3,textTransform:"uppercase"}}>
            <Flame size={13}/> Cheat Meal Check-In
          </div>
          <div style={{fontSize:26,fontWeight:900,color:t.text,letterSpacing:-0.8,marginTop:12}}>
            Did you have a cheat meal today?
          </div>
          <div style={{fontSize:13,color:t.muted,lineHeight:1.65,marginTop:8,maxWidth:640}}>
            Tell me whether you had one, what kind it was, what you ate, and what time you had it. Then I'll build a smarter damage-control plan instead of guessing.
          </div>
        </div>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <button
            onClick={() => updateCheatMealCheckIn({ status: "yes" })}
            style={{
              border:"none",
              borderRadius:16,
              padding:"12px 18px",
              background:cheatMealCheckIn.status === "yes" ? "linear-gradient(135deg,#ef4444,#fb7185)" : t.card2,
              color:cheatMealCheckIn.status === "yes" ? "#fff" : t.text,
              fontSize:14,
              fontWeight:800,
              cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",
            }}
          >
            Yes, I did
          </button>
          <button
            onClick={() => resetCheatMealCheckIn("no")}
            style={{
              border:`1px solid ${cheatMealCheckIn.status === "no" ? "#10b981" : t.border}`,
              borderRadius:16,
              padding:"12px 18px",
              background:cheatMealCheckIn.status === "no" ? "rgba(16,185,129,0.12)" : t.card2,
              color:cheatMealCheckIn.status === "no" ? "#10b981" : t.text,
              fontSize:14,
              fontWeight:800,
              cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",
            }}
          >
            No cheat meal
          </button>
        </div>
      </div>

      {cheatMealCheckIn.status === "yes" && (
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:14,marginTop:18}}>
          <div>
            <div style={{fontSize:12,fontWeight:800,color:t.muted,marginBottom:8}}>Which meal was it?</div>
            <select
              value={cheatMealCheckIn.mealType}
              onChange={(e) => updateCheatMealCheckIn({ mealType: e.target.value })}
              style={{width:"100%",padding:"13px 14px",borderRadius:16,border:`1px solid ${t.border}`,background:t.card2,color:t.text,fontSize:14,fontWeight:700,outline:"none",fontFamily:"'DM Sans',sans-serif"}}
            >
              {MEAL_SEQUENCE.map((mealType) => (
                <option key={mealType} value={mealType}>{MEAL_LABELS[mealType]}</option>
              ))}
            </select>
          </div>

          <div>
            <div style={{fontSize:12,fontWeight:800,color:t.muted,marginBottom:8}}>What type was it?</div>
            <select
              value={cheatMealCheckIn.cheatType}
              onChange={(e) => updateCheatMealCheckIn({ cheatType: e.target.value })}
              style={{width:"100%",padding:"13px 14px",borderRadius:16,border:`1px solid ${t.border}`,background:t.card2,color:t.text,fontSize:14,fontWeight:700,outline:"none",fontFamily:"'DM Sans',sans-serif"}}
            >
              {CHEAT_MEAL_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div style={{gridColumn:"1 / -1"}}>
            <div style={{fontSize:12,fontWeight:800,color:t.muted,marginBottom:8}}>What did you eat?</div>
            <input
              value={cheatMealCheckIn.mealName}
              onChange={(e) => updateCheatMealCheckIn({ mealName: e.target.value })}
              placeholder="Example: burger + fries + coke, paneer butter masala, gulab jamun..."
              style={{width:"100%",padding:"13px 14px",borderRadius:16,border:`1px solid ${t.border}`,background:t.card2,color:t.text,fontSize:14,fontWeight:600,outline:"none",fontFamily:"'DM Sans',sans-serif",boxSizing:"border-box"}}
            />
          </div>

          <div>
            <div style={{fontSize:12,fontWeight:800,color:t.muted,marginBottom:8}}>What time was it?</div>
            <input
              type="time"
              value={cheatMealCheckIn.time}
              onChange={(e) => updateCheatMealCheckIn({ time: e.target.value })}
              style={{width:"100%",padding:"13px 14px",borderRadius:16,border:`1px solid ${t.border}`,background:t.card2,color:t.text,fontSize:14,fontWeight:700,outline:"none",fontFamily:"'DM Sans',sans-serif",boxSizing:"border-box"}}
            />
          </div>

          <div style={{display:"flex",alignItems:"end"}}>
            <div style={{width:"100%",padding:"13px 14px",borderRadius:16,background:"rgba(124,111,247,0.08)",border:`1px solid ${t.border}`}}>
              <div style={{fontSize:12,fontWeight:800,color:"#7c6ff7"}}>Next step</div>
              <div style={{fontSize:13,color:t.text,lineHeight:1.55,marginTop:6}}>
                Fill these details and the personalized damage-control plan will appear just below.
              </div>
            </div>
          </div>
        </div>
      )}

      {cheatMealCheckIn.status === "no" && (
        <div style={{marginTop:18,padding:"16px 18px",borderRadius:18,background:"rgba(16,185,129,0.1)",border:"1px solid rgba(16,185,129,0.2)"}}>
          <div style={{fontSize:14,fontWeight:800,color:"#10b981"}}>Nice. No cheat meal logged.</div>
          <div style={{fontSize:13,color:t.muted,lineHeight:1.6,marginTop:6}}>
            Then no damage-control plan is needed. Stay with the normal meal and workout flow.
          </div>
        </div>
      )}
    </div>
  );
}

function DamageControlCard({ plan }) {
  const t = useTheme();
  const { addMealSuggestion, setPage, setWater } = useApp();

  if (!plan) {
    return null;
  }

  const accent = plan.severity === "high" ? "#ef4444" : plan.severity === "moderate" ? "#f97316" : "#f59e0b";

  return (
    <div style={{
      background:t.card,
      borderRadius:26,
      padding:24,
      marginTop:16,
      border:`1px solid ${t.border}`,
      boxShadow:"0 18px 50px rgba(15,23,42,0.12)",
      overflow:"hidden",
      position:"relative",
    }}>
      <div style={{position:"absolute",top:-90,right:-70,width:220,height:220,borderRadius:"50%",background:`${accent}14`}}/>
      <div style={{position:"absolute",bottom:-60,left:-40,width:160,height:160,borderRadius:"50%",background:"rgba(255,255,255,0.04)"}}/>

      <div style={{position:"relative",display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap",alignItems:"flex-start"}}>
        <div>
          <div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"7px 12px",borderRadius:999,background:`${accent}18`,color:accent,fontSize:11,fontWeight:800,letterSpacing:0.35,textTransform:"uppercase"}}>
            <Flame size={13}/> {plan.title}
          </div>
          <div style={{fontSize:28,fontWeight:900,color:t.text,letterSpacing:-0.9,marginTop:12}}>
            Guilt-free reset
          </div>
          <div style={{fontSize:13,color:t.muted,lineHeight:1.65,marginTop:8,maxWidth:640}}>
            {plan.message}
          </div>
        </div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {[
            plan.surplus > 0 ? `${plan.surplus} kcal over` : "Heavy meal detected",
            `${plan.walkMinutes} min walk`,
            `${Math.round(plan.hydrationTargetMl / 250)} glasses target`,
            `Tomorrow ~${plan.tomorrowCaloriesTarget} kcal`,
          ].map((chip) => (
            <div key={chip} style={{padding:"8px 12px",borderRadius:999,background:t.card2,border:`1px solid ${t.border}`,fontSize:12,fontWeight:700,color:t.text}}>
              {chip}
            </div>
          ))}
        </div>
      </div>

      <div style={{position:"relative",marginTop:18,borderRadius:24,padding:22,background:`linear-gradient(135deg, ${accent} 0%, ${plan.severity === "high" ? "#fb7185" : "#f59e0b"} 100%)`,color:"#fff",boxShadow:`0 18px 42px ${accent}35`}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:18}}>
          <div>
            <div style={{fontSize:12,fontWeight:800,opacity:0.76,letterSpacing:0.35,textTransform:"uppercase"}}>Why this showed up</div>
            <div style={{fontSize:15,lineHeight:1.65,marginTop:8}}>{plan.triggerSummary}</div>

            <div style={{marginTop:16}}>
              <div style={{fontSize:12,fontWeight:800,opacity:0.76,letterSpacing:0.35,textTransform:"uppercase"}}>Tonight</div>
              <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:10}}>
                {plan.tonightSteps.map((step) => (
                  <div key={step} style={{display:"flex",alignItems:"flex-start",gap:8,fontSize:13,lineHeight:1.55}}>
                    <Check size={15} style={{marginTop:2,flexShrink:0}}/>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div style={{fontSize:12,fontWeight:800,opacity:0.76,letterSpacing:0.35,textTransform:"uppercase"}}>Tomorrow reset</div>
            <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:10}}>
              {plan.tomorrowSteps.map((step) => (
                <div key={step} style={{display:"flex",alignItems:"flex-start",gap:8,fontSize:13,lineHeight:1.55}}>
                  <Sparkles size={15} style={{marginTop:2,flexShrink:0}}/>
                  <span>{step}</span>
                </div>
              ))}
            </div>

            {plan.heavyItems.length > 0 && (
              <div style={{marginTop:16}}>
                <div style={{fontSize:12,fontWeight:800,opacity:0.76,letterSpacing:0.35,textTransform:"uppercase"}}>Main triggers</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:10}}>
                  {plan.heavyItems.slice(0, 3).map((item) => (
                    <div key={item.name} style={{padding:"7px 10px",borderRadius:999,background:"rgba(255,255,255,0.12)",border:"1px solid rgba(255,255,255,0.16)",fontSize:12,fontWeight:700}}>
                      {item.name} · {item.cal} kcal
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {plan.resetMeal && (
          <div style={{marginTop:18,padding:"16px 18px",borderRadius:18,background:"rgba(255,255,255,0.12)",border:"1px solid rgba(255,255,255,0.16)"}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap",alignItems:"flex-start"}}>
              <div>
                <div style={{fontSize:12,fontWeight:800,opacity:0.76,letterSpacing:0.35,textTransform:"uppercase"}}>Reset meal</div>
                <div style={{fontSize:22,fontWeight:900,letterSpacing:-0.6,marginTop:6}}>{plan.resetMeal.label}</div>
                <div style={{fontSize:13,opacity:0.82,lineHeight:1.6,marginTop:6,maxWidth:560}}>{plan.resetMeal.note}</div>
              </div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {[
                  `${plan.resetMeal.totals.cal} kcal`,
                  `P:${plan.resetMeal.totals.pro}g`,
                  `C:${plan.resetMeal.totals.carb}g`,
                  `F:${plan.resetMeal.totals.fat}g`,
                ].map((chip) => (
                  <div key={chip} style={{padding:"7px 10px",borderRadius:999,background:"rgba(255,255,255,0.12)",border:"1px solid rgba(255,255,255,0.16)",fontSize:12,fontWeight:800}}>
                    {chip}
                  </div>
                ))}
              </div>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginTop:14}}>
              {plan.resetMeal.items.map((item) => (
                <div key={`${plan.resetMeal.id}-${item.name}`} style={{padding:"11px 13px",borderRadius:14,background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.14)"}}>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:18}}>{item.emoji || "🍽️"}</span>
                    <span style={{fontWeight:800,fontSize:14}}>{item.name}</span>
                  </div>
                  <div style={{fontSize:12,opacity:0.78,marginTop:6}}>
                    {item.qty}{item.unit} · {item.cal} kcal
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:18}}>
          {plan.resetMeal && (
            <button
              onClick={() => addMealSuggestion(plan.resetMeal, "dinner")}
              style={{
                border:"none",
                borderRadius:16,
                padding:"13px 18px",
                background:"#fff",
                color:accent,
                fontSize:14,
                fontWeight:800,
                cursor:"pointer",
                fontFamily:"'DM Sans',sans-serif",
                display:"flex",
                alignItems:"center",
                gap:8,
              }}
            >
              <Plus size={16}/> Add Reset Dinner
            </button>
          )}
          <button
            onClick={() => {
              setWater((prev) => Math.min(8, prev + 2));
              toast("Logged 2 glasses for your reset plan.");
            }}
            style={{
              border:"1px solid rgba(255,255,255,0.22)",
              borderRadius:16,
              padding:"13px 18px",
              background:"rgba(255,255,255,0.08)",
              color:"#fff",
              fontSize:14,
              fontWeight:800,
              cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",
              display:"flex",
              alignItems:"center",
              gap:8,
            }}
          >
            <Droplets size={16}/> Log 2 Glasses
          </button>
          <button
            onClick={() => setPage("exercise")}
            style={{
              border:"1px solid rgba(255,255,255,0.22)",
              borderRadius:16,
              padding:"13px 18px",
              background:"rgba(255,255,255,0.08)",
              color:"#fff",
              fontSize:14,
              fontWeight:800,
              cursor:"pointer",
              fontFamily:"'DM Sans',sans-serif",
              display:"flex",
              alignItems:"center",
              gap:8,
            }}
          >
            <Activity size={16}/> Open Workout Plan
          </button>
        </div>
      </div>
    </div>
  );
}

function Dashboard() {
  const {user,meals,totCal,goal,totMacros,history,water,setWater,setPage,dark,nextMealRecommendation,damageControlPlan} = useApp();
  const t = useTheme();
  const isDesktop = useDesktopLayout();
  const prefersReducedMotion = usePrefersReducedMotion();
  const remaining = Math.max(0, goal-totCal);
  const calorieDelta = goal - totCal;
  const animatedCalories = useAnimatedNumber(totCal, 700);
  const animatedRemaining = useAnimatedNumber(Math.abs(calorieDelta), 620);
  const animatedHydration = useAnimatedNumber(water * 250, 520);
  const proGoal = Math.round(goal*0.3/4), carbGoal = Math.round(goal*0.45/4), fatGoal = Math.round(goal*0.25/9);
  const hydrationMl = water * 250;
  const totalLoggedItems = Object.values(meals).flat().length;
  const activeMealCount = MEAL_SEQUENCE.filter((mealType) => (meals[mealType] || []).length > 0).length;
  const goalMode = user.goal === "lose" ? "Cut Phase" : user.goal === "gain" ? "Build Phase" : "Balance Mode";
  const heroTone = damageControlPlan
    ? "Recovery Mode"
    : calorieDelta < 0
      ? "Tight Finish"
      : remaining > goal * 0.35
        ? "Fuel Window Open"
        : "Cruise Control";
  const focusLine = damageControlPlan
    ? damageControlPlan.coachLine
    : nextMealRecommendation?.headline || "Keep the day balanced and clean.";
  const pieData = [
    {name:"Protein",value:totMacros.pro*4,color:"#5b8def"},
    {name:"Carbs",  value:totMacros.carb*4,color:"#22c55e"},
    {name:"Fat",    value:totMacros.fat*9, color:"#f97316"},
  ];
  const mealCards = MEAL_SEQUENCE.map((mealType) => {
    const items = meals[mealType] || [];
    return {
      mealType,
      label: MEAL_LABELS[mealType],
      count: items.length,
      calories: items.reduce((sum, item) => sum + item.cal, 0),
    };
  });

  return (
    <div style={{padding:isDesktop?"32px 28px 100px":"26px 18px 100px",maxWidth:1120,margin:"0 auto",fontFamily:"'Manrope','DM Sans',sans-serif"}}>
      <TopBar
        title="Dashboard"
        action={
          <button
            onClick={() => setPage("coach")}
            style={{
              border:"none",
              borderRadius:14,
              padding:"11px 14px",
              background:"linear-gradient(135deg,#f97316,#fb7185)",
              color:"#fff",
              display:"flex",
              alignItems:"center",
              gap:8,
              cursor:"pointer",
              fontSize:13,
              fontWeight:800,
              fontFamily:"'Manrope','DM Sans',sans-serif",
              boxShadow:"0 12px 28px rgba(249,115,22,0.26)",
            }}
          >
            <Brain size={16}/> Ask Coach
          </button>
        }
      />

      {/* Hero */}
      <div style={{borderRadius:34,padding:isDesktop?"30px 30px 26px":"24px 20px",marginTop:24,position:"relative",overflow:"hidden",
        background:"linear-gradient(145deg,#0f172a 0%,#16324f 42%,#146c72 100%)",
        boxShadow:"0 28px 80px rgba(15,23,42,0.32)",
        animation:getMotionAnimation(prefersReducedMotion, "heroRiseIn", 620)}}> 
        <div style={{position:"absolute",inset:0,background:"radial-gradient(circle at 20% 16%, rgba(255,255,255,0.16), transparent 22%), radial-gradient(circle at 82% 22%, rgba(251,113,133,0.18), transparent 26%), linear-gradient(120deg, transparent 0%, rgba(255,255,255,0.05) 44%, transparent 70%)"}}/>
        <div style={{position:"absolute",top:-70,right:-50,width:240,height:240,borderRadius:"50%",background:"rgba(255,255,255,0.05)"}}/>
        <div style={{position:"absolute",bottom:-70,left:-30,width:180,height:180,borderRadius:"50%",background:"rgba(255,255,255,0.04)"}}/>
        <div style={{position:"relative",display:"grid",gridTemplateColumns:isDesktop?"minmax(0,1.25fr) minmax(250px,0.95fr)":"1fr",gap:20,alignItems:"center"}}>
          <div style={{color:"#fff"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,flexWrap:"wrap"}}>
              <div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"8px 13px",borderRadius:999,background:"rgba(255,255,255,0.12)",border:"1px solid rgba(255,255,255,0.14)",fontSize:11,fontWeight:800,letterSpacing:0.45,textTransform:"uppercase",animation:calorieDelta < 0 && !prefersReducedMotion ? `softPulse 1.7s ${MOTION_EASE_GENTLE} infinite` : "none"}}>
                <Bell size={13}/> {heroTone}
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:11,opacity:0.68,fontWeight:800,letterSpacing:0.4,textTransform:"uppercase"}}>{user.name}</div>
                  <div style={{fontSize:14,fontWeight:700,opacity:0.82}}>{goalMode}</div>
                </div>
                <AvatarBadge avatarId={user.avatarId} size={52} borderColor="rgba(255,255,255,0.24)"/>
              </div>
            </div>
            <div style={{fontSize:12,fontWeight:800,opacity:0.68,letterSpacing:0.55,textTransform:"uppercase",marginTop:20}}>Daily command center</div>
            <div style={{fontSize:isDesktop?46:38,fontWeight:700,letterSpacing:-1.8,lineHeight:0.98,marginTop:12,fontFamily:"'Fraunces', serif"}}>
              {goalMode} with a steadier finish.
            </div>
            <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",marginTop:16}}>
              <div style={{fontSize:isDesktop?34:28,fontWeight:900,letterSpacing:-1.4,color:"#fff",fontFamily:"'Manrope','DM Sans',sans-serif"}}>
                {animatedCalories.toLocaleString()} kcal
              </div>
              {calorieDelta < 0 && (
                <div style={{display:"inline-flex",alignItems:"center",gap:6,padding:"6px 10px",borderRadius:999,background:"rgba(249,115,22,0.14)",border:"1px solid rgba(255,255,255,0.12)",fontSize:11,fontWeight:800,letterSpacing:0.35,textTransform:"uppercase",animation:prefersReducedMotion ? "none" : `softPulse 1.6s ${MOTION_EASE_GENTLE} infinite`}}>
                  <Flame size={13}/> Calorie burn effect
                </div>
              )}
            </div>
            <div style={{fontSize:15,opacity:0.84,lineHeight:1.7,marginTop:16,maxWidth:620}}>
              {focusLine}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12,marginTop:22}}>
              {[
                {label:"Remaining",value:calorieDelta >= 0 ? `${animatedRemaining.toLocaleString()} kcal` : `${animatedRemaining.toLocaleString()} over`},
                {label:"Meal windows",value:`${activeMealCount}/4 active`},
                {label:"Hydration",value:`${animatedHydration} ml`},
              ].map((item, index) => (
                <div key={item.label} style={{padding:"15px 16px",borderRadius:20,background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.12)",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 440, 120 + index * 70)}}>
                  <div style={{fontSize:11,fontWeight:800,letterSpacing:0.4,textTransform:"uppercase",opacity:0.66}}>{item.label}</div>
                  <div style={{fontSize:22,fontWeight:900,letterSpacing:-1,marginTop:8,fontFamily:"'Manrope','DM Sans',sans-serif"}}>{item.value}</div>
                </div>
              ))}
            </div>
          </div>
          <div style={{display:"grid",gap:14}}>
            <div style={{padding:"18px 18px 16px",borderRadius:28,background:"rgba(255,255,255,0.1)",border:"1px solid rgba(255,255,255,0.14)",backdropFilter:"blur(8px)",display:"flex",justifyContent:"center"}}>
              <CircleProgress
                val={totCal}
                max={goal}
                size={isDesktop ? 182 : 166}
                sw={14}
                valueLabel={`${Math.round((totCal / Math.max(goal, 1)) * 100)}%`}
                subLabel={calorieDelta >= 0 ? `${animatedRemaining.toLocaleString()} kcal left` : `${animatedRemaining.toLocaleString()} kcal over`}
                tone="light"
              />
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10}}>
              {mealCards.map((meal, index) => (
                <div key={meal.mealType} style={{padding:"14px 14px",borderRadius:18,background:"rgba(255,255,255,0.08)",border:"1px solid rgba(255,255,255,0.12)",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 180 + index * 50)}}>
                  <div style={{fontSize:11,fontWeight:800,letterSpacing:0.4,textTransform:"uppercase",opacity:0.66}}>{meal.label}</div>
                  <div style={{fontSize:18,fontWeight:900,letterSpacing:-0.8,marginTop:8}}>{meal.count || 0} items</div>
                  <div style={{fontSize:12,opacity:0.74,marginTop:4}}>{meal.calories} kcal</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Stat Cards */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginTop:20}}>
        <StatCard title="Protein" value={totMacros.pro} unit="g" accent="#5b8def" sub={`Goal: ${proGoal}g`} trend={5} progress={totMacros.pro / Math.max(proGoal, 1)} icon={<Zap size={20} color="#5b8def"/>} delay={80}/>
        <StatCard title="Carbs" value={totMacros.carb} unit="g" accent="#22c55e" sub={`Goal: ${carbGoal}g`} trend={-2} progress={totMacros.carb / Math.max(carbGoal, 1)} icon={<Activity size={20} color="#22c55e"/>} delay={140}/>
        <StatCard title="Fat" value={totMacros.fat} unit="g" accent="#f97316" sub={`Goal: ${fatGoal}g`} trend={3} progress={totMacros.fat / Math.max(fatGoal, 1)} icon={<Droplets size={20} color="#f97316"/>} delay={200}/>
        <StatCard title="Meals Logged" value={totalLoggedItems} unit="items" accent="#14b8a6" sub={`${activeMealCount}/4 meal windows active`} progress={activeMealCount / 4} icon={<Utensils size={20} color="#14b8a6"/>} delay={260}/>
      </div>

      {/* Macro Progress */}
      <div style={{background:t.card,borderRadius:28,padding:24,marginTop:16,border:`1px solid ${t.border}`,boxShadow:"0 18px 46px rgba(15,23,42,0.08)",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 520, 180)}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:16,flexWrap:"wrap",marginBottom:20}}>
          <div>
            <div style={{fontSize:11,fontWeight:800,letterSpacing:0.45,textTransform:"uppercase",color:"#5b8def"}}>Macro balance</div>
            <h3 style={{fontSize:28,fontWeight:700,color:t.text,margin:"8px 0 0",letterSpacing:-1.2,fontFamily:"'Fraunces', serif"}}>Energy split for the day.</h3>
          </div>
          <div style={{padding:"8px 12px",borderRadius:999,background:t.card2,border:`1px solid ${t.border}`,fontSize:12,fontWeight:800,color:t.text}}>
            {totCal.toLocaleString()} kcal logged
          </div>
        </div>
        <MacroBar label="Protein" val={totMacros.pro} max={proGoal} color="#5b8def"/>
        <MacroBar label="Carbohydrates" val={totMacros.carb} max={carbGoal} color="#22c55e"/>
        <MacroBar label="Fat" val={totMacros.fat} max={fatGoal} color="#f97316"/>
      </div>

      <CheatMealCheckInCard/>
      <DamageControlCard plan={damageControlPlan}/>
      <WhatToEatNextCard recommendation={nextMealRecommendation}/>

      {/* Charts */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))",gap:16,marginTop:16}}>
        <div style={{background:t.card,borderRadius:28,padding:24,border:`1px solid ${t.border}`,boxShadow:"0 18px 46px rgba(15,23,42,0.08)",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 520, 240)}}>
          <div style={{fontSize:11,fontWeight:800,letterSpacing:0.45,textTransform:"uppercase",color:"#22c55e"}}>Weekly trend</div>
          <h3 style={{fontSize:28,fontWeight:700,color:t.text,margin:"8px 0 20px",letterSpacing:-1.2,fontFamily:"'Fraunces', serif"}}>Seven-day calorie story.</h3>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={history}>
              <defs>
                <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.35}/>
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={dark?"#1e1e30":"#f0f0ff"} vertical={false}/>
              <XAxis dataKey="day" tick={{fontSize:11,fill:t.muted,fontFamily:"'Manrope','DM Sans',sans-serif"}} axisLine={false} tickLine={false}/>
              <YAxis hide/>
              <Tooltip contentStyle={{background:t.card,border:`1px solid ${t.border}`,borderRadius:12,color:t.text,fontFamily:"'Manrope','DM Sans',sans-serif"}} formatter={v=>[`${v} kcal`]}/>
              <Area type="monotone" dataKey="calories" stroke="#22c55e" strokeWidth={2.5} fill="url(#ag)" isAnimationActive={!prefersReducedMotion} animationDuration={720} animationEasing="ease-out"/>
              <Area type="monotone" dataKey="goal" stroke="#f97316" strokeWidth={1.5} strokeDasharray="5 4" fill="none" isAnimationActive={!prefersReducedMotion} animationDuration={580} animationBegin={120} animationEasing="ease-out"/>
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div style={{background:t.card,borderRadius:28,padding:24,border:`1px solid ${t.border}`,boxShadow:"0 18px 46px rgba(15,23,42,0.08)",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 520, 300)}}>
          <div style={{fontSize:11,fontWeight:800,letterSpacing:0.45,textTransform:"uppercase",color:"#f97316"}}>Calorie sources</div>
          <h3 style={{fontSize:28,fontWeight:700,color:t.text,margin:"8px 0 20px",letterSpacing:-1.2,fontFamily:"'Fraunces', serif"}}>Where today's energy came from.</h3>
          {totCal>0 ? (
            <div style={{display:"flex",alignItems:"center",gap:16}}>
              <ResponsiveContainer width="55%" height={150}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={38} outerRadius={60} paddingAngle={4} dataKey="value" isAnimationActive={!prefersReducedMotion} animationDuration={700} animationBegin={80}>
                    {pieData.map((e,i)=><Cell key={i} fill={e.color}/>)}
                  </Pie>
                  <Tooltip contentStyle={{background:t.card,border:`1px solid ${t.border}`,borderRadius:10,color:t.text,fontFamily:"'Manrope','DM Sans',sans-serif"}}/>
                </PieChart>
              </ResponsiveContainer>
              <div style={{flex:1}}>
                {pieData.map(d=>(
                  <div key={d.name} style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
                    <div style={{width:10,height:10,borderRadius:99,background:d.color,flexShrink:0}}/>
                    <span style={{fontSize:13,color:t.muted,flex:1}}>{d.name}</span>
                    <span style={{fontSize:13,fontWeight:700,color:t.text}}>{d.value} cal</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:150,color:t.muted,fontSize:13}}>
              Log food to see breakdown
            </div>
          )}
        </div>
      </div>

      {/* Water */}
      <div style={{background:t.card,borderRadius:28,padding:24,marginTop:16,border:`1px solid ${t.border}`,boxShadow:"0 18px 46px rgba(15,23,42,0.08)",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 520, 360)}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <div>
            <div style={{fontSize:11,fontWeight:800,letterSpacing:0.45,textTransform:"uppercase",color:"#0ea5e9"}}>Hydration</div>
            <h3 style={{fontSize:28,fontWeight:700,color:t.text,margin:"8px 0 0",letterSpacing:-1.2,fontFamily:"'Fraunces', serif"}}>Keep the system topped up.</h3>
          </div>
          <span style={{fontSize:13,fontWeight:800,color:"#0284c7",padding:"8px 12px",borderRadius:999,background:"rgba(14,165,233,0.08)"}}>{animatedHydration}ml / 2000ml</span>
        </div>
        <div style={{height:8,borderRadius:999,background:"rgba(56,189,248,0.12)",overflow:"hidden",marginBottom:16}}>
          <div style={{height:"100%",width:"100%",borderRadius:999,background:"linear-gradient(90deg,#38bdf8,#14b8a6)",transform:`scaleX(${Math.min((water/8)*100,100) / 100})`,transformOrigin:"left center",transition:prefersReducedMotion?"none":`transform 320ms ${MOTION_EASE_GENTLE}`}}/>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          {Array.from({length:8}).map((_,i)=>(
            <button key={i} onClick={()=>setWater(i+1)} style={{
              width:32,height:42,borderRadius:12,border:`2px solid ${i<water?"#38bdf8":"rgba(56,189,248,0.2)"}`,
              background:i<water?"linear-gradient(180deg, rgba(56,189,248,0.22), rgba(20,184,166,0.1))":"transparent",
              cursor:"pointer",transition:"all 0.15s",
              transform:i<water?"scaleY(1.05)":"scaleY(1)",
            }}/>
          ))}
          <span style={{fontSize:13,color:t.muted,marginLeft:4}}>{water}/8</span>
        </div>
        <div style={{fontSize:11,color:t.muted,marginTop:10}}>Tap to log glasses or push hydration up before dinner.</div>
      </div>

      {/* Quick Actions */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:16,marginTop:16}}>
        <button onClick={()=>setPage("food-search")} style={{
          padding:"22px 24px",borderRadius:26,border:"none",cursor:"pointer",
          background:"linear-gradient(135deg,#f97316,#fb7185)",color:"#fff",display:"flex",alignItems:"center",gap:16,
          fontFamily:"'Manrope','DM Sans',sans-serif",textAlign:"left",
          boxShadow:"0 14px 34px rgba(249,115,22,0.26)",transition:`transform 180ms ${MOTION_EASE_GENTLE},opacity 180ms ${MOTION_EASE_GENTLE},box-shadow 180ms ${MOTION_EASE_GENTLE}`,
          animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 420),
        }}
        onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-3px) scale(1.01)";e.currentTarget.style.opacity="0.94";e.currentTarget.style.boxShadow="0 22px 40px rgba(249,115,22,0.22)";}}
        onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0) scale(1)";e.currentTarget.style.opacity="1";e.currentTarget.style.boxShadow="0 14px 34px rgba(249,115,22,0.26)";}}>
          <div style={{width:44,height:44,borderRadius:14,background:"rgba(255,255,255,0.2)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            <Plus size={22} color="#fff"/>
          </div>
          <div>
            <div style={{fontWeight:800,fontSize:16}}>Add Food</div>
            <div style={{fontSize:12,opacity:0.7,marginTop:2}}>Search database</div>
          </div>
        </button>
        <button onClick={()=>setPage("meal-tracker")} style={{
          padding:"22px 24px",borderRadius:26,border:`1px solid ${t.border}`,cursor:"pointer",
          background:t.card,color:t.text,display:"flex",alignItems:"center",gap:16,
          fontFamily:"'Manrope','DM Sans',sans-serif",textAlign:"left",transition:`transform 180ms ${MOTION_EASE_GENTLE},border-color 180ms ${MOTION_EASE_GENTLE},box-shadow 180ms ${MOTION_EASE_GENTLE}`,
          animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 480),
        }}
        onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-3px)";e.currentTarget.style.borderColor="#f97316";e.currentTarget.style.boxShadow="0 18px 34px rgba(15,23,42,0.12)";}}
        onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.borderColor=t.border;e.currentTarget.style.boxShadow="none";}}>
          <div style={{width:44,height:44,borderRadius:14,background:"rgba(249,115,22,0.1)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            <Utensils size={22} color="#f97316"/>
          </div>
          <div>
            <div style={{fontWeight:800,fontSize:16}}>View Meals</div>
            <div style={{fontSize:12,color:t.muted,marginTop:2}}>Today's log</div>
          </div>
        </button>
        <button onClick={()=>setPage("exercise")} style={{
          padding:"22px 24px",borderRadius:26,border:`1px solid ${t.border}`,cursor:"pointer",
          background:t.card,color:t.text,display:"flex",alignItems:"center",gap:16,
          fontFamily:"'Manrope','DM Sans',sans-serif",textAlign:"left",transition:`transform 180ms ${MOTION_EASE_GENTLE},border-color 180ms ${MOTION_EASE_GENTLE},box-shadow 180ms ${MOTION_EASE_GENTLE}`,
          animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 540),
        }}
        onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-3px)";e.currentTarget.style.borderColor="#22c55e";e.currentTarget.style.boxShadow="0 18px 34px rgba(15,23,42,0.12)";}}
        onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.borderColor=t.border;e.currentTarget.style.boxShadow="none";}}>
          <div style={{width:44,height:44,borderRadius:14,background:"rgba(34,197,94,0.1)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
            <Dumbbell size={22} color="#22c55e"/>
          </div>
          <div>
            <div style={{fontWeight:800,fontSize:16}}>Open Workout Plan</div>
            <div style={{fontSize:12,color:t.muted,marginTop:2}}>Pair food with movement</div>
          </div>
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// FOOD SEARCH
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// FOOD NUTRITION DETAIL MODAL
// ─────────────────────────────────────────────
function NutritionModal({ food: rawFood, onClose, onAdd }) {
  const t = useTheme();
  const food = useMemo(() => {
    if (!rawFood) {
      return null;
    }

    return { ...normalizeFoodRecord(rawFood), ...rawFood };
  }, [rawFood]);
  const { isClosing, requestClose, prefersReducedMotion } = useModalDismiss(onClose, 220);
  const hasCompleteMacros = food?.hasCompleteMacros !== false;
  const macrosEstimated = food?.macrosEstimated === true;
  const isRecipeImport = food ? isRecipeImportFood(food) : false;
  const isAiScanFood = food?.source === "ai-scan";
  const recipeIngredients = Array.isArray(food?.recipeIngredients) ? food.recipeIngredients : [];
  const recipeSteps = Array.isArray(food?.recipeSteps) ? food.recipeSteps : [];
  const recipeNotes = Array.isArray(food?.notes) ? food.notes : [];
  const ingredientCoverage = food?.ingredientCoverage || null;
  const cal = toFoodNumber(food?.cal), pro = toFoodNumber(food?.pro), carb = toFoodNumber(food?.carb), fat = toFoodNumber(food?.fat);
  const pPct = hasCompleteMacros ? Math.round((pro * 4 / cal) * 100) || 0 : 0;
  const cPct = hasCompleteMacros ? Math.round((carb * 4 / cal) * 100) || 0 : 0;
  const fPct = hasCompleteMacros ? Math.round((fat * 9 / cal) * 100) || 0 : 0;
  const fiber = food?.fiber ?? +(fat * 0.3 + carb * 0.08).toFixed(1);
  const sugar = food?.sugar ?? +(carb * 0.35).toFixed(1);
  const sodium = food?.sodium ?? Math.round(cal * 0.6);
  const gi = food.cat === "Fruit" ? "Medium (55–70)" : food.cat === "Grains" ? "Medium–High" : food.cat === "Vegetables" ? "Low (<40)" : food.cat === "Non-Veg" ? "Low (0–20)" : food.cat === "Legumes" ? "Low (30–50)" : "Varies";
  const rawHealthScore = food.score ?? (hasCompleteMacros ? Math.round(8 - (fat / 5) + (pro / 8)) : 6);
  const healthScore = Math.max(0, Math.min(10, Math.round(toFoodNumber(rawHealthScore))));
  const animatedCalories = useAnimatedNumber(cal, 620);
  if (!food) {
    return null;
  }
  const detailRows = [
    ...(hasCompleteMacros ? [
      { label: "🌾 Dietary Fiber", val: `${fiber}g` },
      { label: "🍬 Sugar", val: `${sugar}g` },
      { label: "🧂 Sodium (est.)", val: `${sodium}mg` },
      { label: "📊 Glycemic Index", val: gi },
    ] : [
      { label: "🧾 Data Type", val: "Calories only" },
      { label: "🗂️ Source", val: food.source === "reference-db" || food.source === "nutritrack-curated-dataset" ? "MongoDB reference DB" : "Reference dataset" },
      { label: "📏 Serving", val: `${food.srv}${food.unit}` },
      { label: "📊 Glycemic Index", val: gi },
    ]),
    ...(macrosEstimated ? [
      {
        label: "🧠 Nutrition Type",
        val: isRecipeImport
          ? food.macroSource === "recipe_site_nutrition_fallback"
            ? "Recipe site nutrition"
            : "Ingredient-estimated recipe"
          : "Estimated macros",
      },
      {
        label: "🗂️ Source",
        val: isRecipeImport ? (food.sourceHost || "Recipe website") : "MongoDB reference DB",
      },
    ] : []),
    ...(isRecipeImport ? [
      { label: "🎥 Source Type", val: food.sourceKind === "youtube-video" ? "YouTube recipe video" : "Recipe website" },
      { label: "🍽️ Recipe Servings", val: `${food.recipeServings || 1} servings` },
      { label: "🔗 Ingredient Match", val: ingredientCoverage ? `${ingredientCoverage.matched}/${ingredientCoverage.total} (${ingredientCoverage.percent}%)` : "In progress" },
    ] : []),
    ...(isAiScanFood ? [
      { label: "📷 Scan Confidence", val: `${food.confidence || 0}%` },
      { label: "🧠 Scan Source", val: food.scanMatchedFoodName ? `Matched with ${food.scanMatchedFoodName}` : "Direct AI estimate" },
      { label: "⚖️ Portion Basis", val: food.scanServingBasis === "matched_serving" ? "Matched serving size" : food.scanServingBasis === "matched_calories" ? "Matched by calories" : "AI-estimated serving" },
    ] : []),
    { label: "💧 Water Content", val: food.cat === "Fruit" || food.cat === "Vegetables" ? "High (>80%)" : "Moderate" },
    { label: "🏷️ Category", val: food.cat },
  ];
  const MacroPie = ({ pct, color, label, grams, kcal }) => (
    <div style={{ textAlign: "center" }}>
      <div style={{ position: "relative", width: 70, height: 70, margin: "0 auto 8px" }}>
        <svg viewBox="0 0 36 36" style={{ transform: "rotate(-90deg)", width: 70, height: 70 }}>
          <circle cx="18" cy="18" r="15.9" fill="none" stroke={t.border} strokeWidth="3.5" />
          <circle cx="18" cy="18" r="15.9" fill="none" stroke={color} strokeWidth="3.5"
            strokeDasharray={`${pct} ${100 - pct}`} strokeLinecap="round" />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, color }}>
          {pct}%
        </div>
      </div>
      <div style={{ fontWeight: 800, fontSize: 15, color: t.text }}>{grams}g</div>
      <div style={{ fontSize: 11, color: t.muted, marginTop: 2 }}>{label}</div>
      <div style={{ fontSize: 10, color, fontWeight: 600 }}>{kcal} kcal</div>
    </div>
  );
  const modal = (
    <div style={{
      position: "fixed", inset: 0, zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
      background: "rgba(0,0,0,0.75)", backdropFilter: "blur(10px)",
      animation: prefersReducedMotion ? "none" : `${isClosing ? "modalFadeOut" : "modalFadeIn"} 220ms ${MOTION_EASE_GENTLE} both`,
    }}
      onClick={e => { if (e.target === e.currentTarget) requestClose(); }}>
      <div style={{
        background: t.card, borderRadius: 28, width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto", fontFamily: "'DM Sans',sans-serif",
        animation: prefersReducedMotion ? "none" : `${isClosing ? "modalSheetOut" : "modalSheetIn"} 260ms ${MOTION_EASE_SMOOTH} both`,
      }}>
        {/* Header */}
        <div style={{ padding: "22px 22px 0", position: "sticky", top: 0, background: t.card, zIndex: 1, borderBottom: `1px solid ${t.border}`, paddingBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ width: 56, height: 56, borderRadius: 16, background: "rgba(124,111,247,0.1)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28 }}>{food.emoji || "🍽️"}</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18, color: t.text }}>{food.name}</div>
                <div style={{ fontSize: 12, color: t.muted, marginTop: 3 }}>Per {food.srv}{food.unit} · {food.cat}</div>
              </div>
            </div>
            <button onClick={requestClose} style={{ width: 34, height: 34, borderRadius: 11, border: `1px solid ${t.border}`, background: t.card2, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: t.muted, flexShrink: 0 }}><X size={16} /></button>
          </div>
        </div>
        <div style={{ padding: "20px 22px 24px" }}>
          {/* Calorie banner */}
          <div style={{ background: "linear-gradient(135deg,#7c6ff7,#a78bfa)", borderRadius: 18, padding: "18px 22px", marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <div style={{ fontSize: 38, fontWeight: 900, color: "#fff", lineHeight: 1 }}>{animatedCalories}</div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.8)", fontWeight: 600, marginTop: 4 }}>Calories per {food.srv}{food.unit}</div>
              {isRecipeImport && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)", fontWeight: 700, marginTop: 8 }}>Imported recipe · {ingredientCoverage ? `${ingredientCoverage.percent}% ingredient match` : "ingredient-matched"} </div>}
              {isAiScanFood && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)", fontWeight: 700, marginTop: 8 }}>{food.scanMatchedFoodName ? `AI scan · matched with ${food.scanMatchedFoodName}` : "AI scan · direct model estimate"}</div>}
              {!hasCompleteMacros && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.72)", fontWeight: 700, marginTop: 8 }}>Reference database item · macros unavailable</div>}
              {macrosEstimated && !isRecipeImport && !isAiScanFood && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.75)", fontWeight: 700, marginTop: 8 }}>Reference database item · estimated macro profile</div>}
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)" }}>Health Score</div>
              <div style={{ fontSize: 26, fontWeight: 900, color: "#fff" }}>{"⭐".repeat(Math.min(healthScore, 5))}</div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)" }}>{healthScore}/10</div>
            </div>
          </div>
          {hasCompleteMacros ? (
            <div style={{ background: t.card2, borderRadius: 18, padding: "18px", marginBottom: 16, border: `1px solid ${t.border}` }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: t.text, marginBottom: 16 }}>Macronutrient Breakdown</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <MacroPie pct={pPct} color="#6366f1" label="Protein" grams={pro} kcal={Math.round(pro * 4)} />
                <MacroPie pct={cPct} color="#10b981" label="Carbs" grams={carb} kcal={Math.round(carb * 4)} />
                <MacroPie pct={fPct} color="#f59e0b" label="Fat" grams={fat} kcal={Math.round(fat * 9)} />
              </div>
            </div>
          ) : (
            <div style={{ background: "rgba(245,158,11,0.08)", borderRadius: 18, padding: "16px 18px", marginBottom: 16, border: "1px solid rgba(245,158,11,0.24)" }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: t.text, marginBottom: 6 }}>Calories-only Reference Food</div>
              <div style={{ fontSize: 12, color: t.muted, lineHeight: 1.55 }}>
                This item is coming from your MongoDB reference database. Calories are available per serving, but detailed macros have not been stored for this food yet.
              </div>
            </div>
          )}
          {macrosEstimated && (
            <div style={{ background: "rgba(14,165,233,0.08)", borderRadius: 18, padding: "16px 18px", marginBottom: 16, border: "1px solid rgba(14,165,233,0.22)" }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: t.text, marginBottom: 6 }}>Estimated Nutrition Breakdown</div>
              <div style={{ fontSize: 12, color: t.muted, lineHeight: 1.55 }}>
                {isRecipeImport
                  ? "These per-serving macros were built from the scraped ingredient list and parsed serving count. They are smart estimates, so use them as guidance rather than a lab-verified label."
                  : "These protein, carb, and fat values are estimated from the food category and calorie density so the nutrition chart can still guide you."}
              </div>
            </div>
          )}
          {/* Detail grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
            {detailRows.map(r => (
              <div key={r.label} style={{ background: t.card2, borderRadius: 12, padding: "12px 14px", border: `1px solid ${t.border}` }}>
                <div style={{ fontSize: 11, color: t.muted, fontWeight: 600, marginBottom: 4 }}>{r.label}</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{r.val}</div>
              </div>
            ))}
          </div>
          {isRecipeImport && recipeNotes.length > 0 && (
            <div style={{ background: "rgba(249,115,22,0.08)", borderRadius: 16, padding: "14px 16px", marginBottom: 16, border: "1px solid rgba(249,115,22,0.2)" }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: t.text, marginBottom: 8 }}>Recipe Import Notes</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {recipeNotes.slice(0, 3).map((note, index) => (
                  <div key={index} style={{ fontSize: 12, color: t.muted, lineHeight: 1.5 }}>{note}</div>
                ))}
              </div>
            </div>
          )}
          {isRecipeImport && recipeIngredients.length > 0 && (
            <div style={{ background: t.card2, borderRadius: 16, padding: "16px", marginBottom: 20, border: `1px solid ${t.border}` }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: t.text, marginBottom: 12 }}>Scraped Ingredients</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {recipeIngredients.slice(0, 6).map((ingredient, index) => (
                  <div key={`${ingredient.text}-${index}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", paddingBottom: 10, borderBottom: index === Math.min(recipeIngredients.length, 6) - 1 ? "none" : `1px solid ${t.border}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: t.text }}>{ingredient.text}</div>
                      <div style={{ fontSize: 11, color: t.muted, marginTop: 4 }}>
                        {ingredient.matched
                          ? `Matched to ${ingredient.matchedFood?.name} · ${ingredient.calories} kcal`
                          : "Not matched in the current nutrition catalog"}
                      </div>
                    </div>
                    <div style={{ flexShrink: 0, fontSize: 10, fontWeight: 800, color: ingredient.matched ? "#10b981" : "#f59e0b", background: ingredient.matched ? "rgba(16,185,129,0.12)" : "rgba(245,158,11,0.12)", padding: "5px 8px", borderRadius: 99 }}>
                      {ingredient.matched ? ingredient.confidence : "Unmatched"}
                    </div>
                  </div>
                ))}
              </div>
              {recipeIngredients.length > 6 && <div style={{ fontSize: 11, color: t.muted, marginTop: 10 }}>+{recipeIngredients.length - 6} more ingredients in this recipe</div>}
            </div>
          )}
          {isRecipeImport && recipeSteps.length > 0 && (
            <div style={{ background: t.card2, borderRadius: 16, padding: "16px", marginBottom: 20, border: `1px solid ${t.border}` }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: t.text, marginBottom: 12 }}>Recipe Steps</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {recipeSteps.slice(0, 6).map((step, index) => (
                  <div key={`${step}-${index}`} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <div style={{ width: 24, height: 24, borderRadius: 999, background: "rgba(124,111,247,0.12)", color: "#7c6ff7", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{index + 1}</div>
                    <div style={{ fontSize: 12, color: t.text, lineHeight: 1.55 }}>{step}</div>
                  </div>
                ))}
              </div>
              {recipeSteps.length > 6 && <div style={{ fontSize: 11, color: t.muted, marginTop: 10 }}>+{recipeSteps.length - 6} more steps in this recipe</div>}
            </div>
          )}
          {hasCompleteMacros && (
            <div style={{ background: t.card2, borderRadius: 16, padding: "16px", marginBottom: 20, border: `1px solid ${t.border}` }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: t.text, marginBottom: 12 }}>Calorie Source</div>
              {[
                { label: "Protein", pct: pPct, color: "#6366f1", kcal: Math.round(pro * 4) },
                { label: "Carbs", pct: cPct, color: "#10b981", kcal: Math.round(carb * 4) },
                { label: "Fat", pct: fPct, color: "#f59e0b", kcal: Math.round(fat * 9) },
              ].map(b => (
                <div key={b.label} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 600, color: t.muted, marginBottom: 5 }}>
                    <span style={{ color: b.color }}>{b.label}</span>
                    <span>{b.kcal} kcal ({b.pct}%)</span>
                  </div>
                  <div style={{ height: 7, background: t.border, borderRadius: 99, overflow: "hidden" }}>
                    <div style={{
                      height: "100%",
                      width: "100%",
                      background: b.color,
                      borderRadius: 99,
                      transform: `scaleX(${b.pct / 100})`,
                      transformOrigin: "left center",
                      transition: prefersReducedMotion ? "none" : `transform 760ms ${MOTION_EASE_SMOOTH}`,
                    }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          <button onClick={() => { onAdd(food); requestClose(); }} style={{
            width: "100%", padding: "15px", borderRadius: 16, border: "none",
            background: "linear-gradient(135deg,#7c6ff7,#a78bfa)", color: "#fff",
            fontSize: 15, fontWeight: 800, cursor: "pointer", fontFamily: "'DM Sans',sans-serif",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
            boxShadow: "0 8px 24px rgba(124,111,247,0.4)",
            transition: `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, opacity 180ms ${MOTION_EASE_GENTLE}`,
          }}>
            <Plus size={18} /> Add to Meal Log
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return modal;
  }

  return createPortal(modal, document.body);
}

function RecipeImportPanel({ onImported }) {
  const t = useTheme();
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recentRecipe, setRecentRecipe] = useState(null);

  const importRecipe = async () => {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setError("Paste a recipe URL first.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE_URL}/api/public/recipes/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmedUrl }),
      });
      const payload = await res.json();

      if (!res.ok || !payload.success) {
        throw new Error(payload.message || "Recipe import failed.");
      }

      if (!payload.data?.food?.name) {
        throw new Error("Recipe data came back incomplete.");
      }

      const importedFood = mapImportedRecipeToAppFood(payload.data?.food || {});
      setRecentRecipe(importedFood);
      onImported(importedFood);
      setUrl("");
      toast(`${importedFood.name} imported from recipe URL!`);
    } catch (e) {
      setError(e.message || "Recipe import failed.");
      toast("Recipe import failed. Try another recipe URL.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:24,padding:20,marginTop:24,marginBottom:18,boxShadow:"0 16px 32px rgba(15,23,42,0.08)"}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
        <div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:38,height:38,borderRadius:14,background:"linear-gradient(135deg,#7c6ff7,#f97316)",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 10px 20px rgba(124,111,247,0.22)"}}>
                  <Upload size={16} color="#fff"/>
                </div>
                <div>
                  <div style={{fontSize:18,fontWeight:800,color:t.text}}>Recipe Importer</div>
              <div style={{fontSize:12,color:t.muted,marginTop:3}}>Paste a recipe page or YouTube recipe URL and NutriTrack will estimate per-serving macros from the scraped ingredients.</div>
                </div>
              </div>
        </div>
        <div style={{fontSize:11,fontWeight:700,color:"#7c6ff7",background:"rgba(124,111,247,0.12)",padding:"7px 10px",borderRadius:99}}>
          Website to meal-ready macros
        </div>
      </div>

      <div style={{display:"flex",gap:10,marginTop:16,flexWrap:"wrap"}}>
        <input
          value={url}
          onChange={e=>setUrl(e.target.value)}
          onKeyDown={e=>{ if(e.key==="Enter"){ e.preventDefault(); importRecipe(); } }}
          placeholder="Paste recipe page or YouTube URL here..."
          style={{
            flex:"1 1 320px",padding:"13px 16px",borderRadius:16,border:`2px solid ${error?"rgba(239,68,68,0.45)":t.border}`,
            background:t.card2,color:t.text,fontSize:14,fontWeight:500,outline:"none",fontFamily:"'DM Sans',sans-serif",
          }}
          onFocus={e=>{e.target.style.borderColor="#7c6ff7";}}
          onBlur={e=>{e.target.style.borderColor=error?"rgba(239,68,68,0.45)":t.border;}}
        />
        <button
          onClick={importRecipe}
          disabled={loading}
          style={{
            padding:"0 18px",minHeight:48,borderRadius:16,border:"none",background:"linear-gradient(135deg,#7c6ff7,#a855f7)",
            color:"#fff",fontSize:13,fontWeight:800,cursor:loading?"default":"pointer",fontFamily:"'DM Sans',sans-serif",
            display:"flex",alignItems:"center",justifyContent:"center",gap:8,boxShadow:"0 10px 24px rgba(124,111,247,0.3)",opacity:loading?0.8:1,
          }}
        >
          {loading ? <Loader2 size={16} style={{animation:"spin 1s linear infinite"}}/> : <Sparkles size={16}/>}
          {loading ? "Importing..." : "Import Recipe"}
        </button>
      </div>

      {error && <div style={{marginTop:12,fontSize:12,fontWeight:700,color:"#ef4444"}}>{error}</div>}

      {recentRecipe && (
        <div style={{marginTop:16,background:t.card2,border:`1px solid ${t.border}`,borderRadius:18,padding:16}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
            <div style={{minWidth:0}}>
              <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
                <div style={{fontSize:24}}>{recentRecipe.emoji}</div>
                <div style={{fontSize:16,fontWeight:800,color:t.text}}>{recentRecipe.name}</div>
                <div style={{fontSize:10,fontWeight:800,color:"#f97316",background:"rgba(249,115,22,0.12)",padding:"5px 8px",borderRadius:99}}>Imported Recipe</div>
              </div>
              <div style={{fontSize:12,color:t.muted,marginTop:8}}>
                {recentRecipe.sourceKind === "youtube-video" ? "YouTube recipe video" : (recentRecipe.sourceHost || "recipe website")} · {recentRecipe.recipeServings || 1} servings · {recentRecipe.ingredientCoverage ? `${recentRecipe.ingredientCoverage.percent}% ingredient match` : "ingredient-matched"}
              </div>
            </div>
            <div style={{display:"flex",gap:16,flexWrap:"wrap"}}>
              {[{label:"Cal",value:recentRecipe.cal,color:"#f59e0b"},{label:"Pro",value:`${recentRecipe.pro}g`,color:"#6366f1"},{label:"Carb",value:`${recentRecipe.carb}g`,color:"#10b981"},{label:"Fat",value:`${recentRecipe.fat}g`,color:"#f97316"}].map((item)=>(
                <div key={item.label} style={{minWidth:58,textAlign:"center"}}>
                  <div style={{fontSize:18,fontWeight:800,color:item.color}}>{item.value}</div>
                  <div style={{fontSize:10,color:t.muted,fontWeight:700,marginTop:2}}>{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FoodSearch() {
  const {foods, referenceDbStatus} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [selected, setSelected] = useState(null);
  const [showAI, setShowAI] = useState(false);
  const [extraFoods, setExtraFoods] = useState([]);
  const [nutrFood, setNutrFood] = useState(null); // for nutrition detail modal

  const handleImportedRecipe = useCallback((food) => {
    setExtraFoods((prev) => [food, ...prev.filter((item) => item.id !== food.id)]);
    setCat("All");
    setNutrFood({ ...normalizeFoodRecord(food), ...food });
  }, []);

  const allFoods = [...foods, ...extraFoods];
  const cats = ["All", ...new Set(allFoods.map(f=>f.cat))];
  const filtered = allFoods.filter(f => {
    const mq = f.name.toLowerCase().includes(q.toLowerCase());
    const mc = cat==="All" || f.cat===cat;
    return mq && mc;
  });
  const animatedResultsCount = useAnimatedNumber(filtered.length, 260);

  return (
    <div style={{padding:"28px 24px 100px",maxWidth:960,margin:"0 auto",fontFamily:"'DM Sans',sans-serif",animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 440)}}>
      <TopBar title="Food Search" action={
        <button onClick={()=>setShowAI(true)} style={{
          display:"flex",alignItems:"center",gap:8,padding:"9px 16px",borderRadius:12,border:"none",
          background:"linear-gradient(135deg,#a855f7,#ec4899)",color:"#fff",fontSize:13,fontWeight:700,cursor:"pointer",
          fontFamily:"'DM Sans',sans-serif",boxShadow:"0 4px 16px rgba(168,85,247,0.4)",
          transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
        }}>
          <Camera size={15}/><span>AI Scan</span>
        </button>
      }/>

      <RecipeImportPanel onImported={handleImportedRecipe}/>

      {/* Search */}
      <div style={{position:"relative",marginTop:24,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 70)}}>
        <Search size={17} style={{position:"absolute",left:16,top:"50%",transform:"translateY(-50%)",color:t.muted}}/>
        <input value={q} onChange={e=>setQ(e.target.value)}
          placeholder="Search foods… (e.g. chicken breast, banana)"
          style={{
            width:"100%",padding:"14px 44px 14px 48px",borderRadius:18,
            border:`2px solid ${t.border}`,background:t.card,
            color:t.text,fontSize:14,fontWeight:500,outline:"none",
            fontFamily:"'DM Sans',sans-serif",boxSizing:"border-box",
            transition:prefersReducedMotion ? "none" : `border-color 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, transform 180ms ${MOTION_EASE_GENTLE}`,
          }}
          onFocus={e=>{e.target.style.borderColor="#7c6ff7";e.target.style.boxShadow="0 0 0 4px rgba(124,111,247,0.12)";e.target.style.transform="translateY(-1px)";}}
          onBlur={e=>{e.target.style.borderColor=t.border;e.target.style.boxShadow="none";e.target.style.transform="translateY(0)";}}
        />
        {q && <button onClick={()=>setQ("")} style={{position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",border:"none",background:"none",cursor:"pointer",color:t.muted,padding:4,transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}`}}><X size={15}/></button>}
      </div>

      {/* Categories */}
      <div style={{display:"flex",gap:8,overflowX:"auto",paddingBottom:8,marginBottom:20,WebkitOverflowScrolling:"touch",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 110)}}>
        {cats.map((c, index)=>(
          <button key={c} onClick={()=>setCat(c)} style={{
            flexShrink:0,padding:"7px 16px",borderRadius:99,border:`2px solid ${cat===c?"#7c6ff7":t.border}`,
            background:cat===c?"rgba(124,111,247,0.12)":t.card,
            color:cat===c?"#7c6ff7":t.muted,fontSize:12,fontWeight:700,cursor:"pointer",
            fontFamily:"'DM Sans',sans-serif",
            transition:prefersReducedMotion ? "none" : `transform 160ms ${MOTION_EASE_GENTLE}, border-color 160ms ${MOTION_EASE_GENTLE}, color 160ms ${MOTION_EASE_GENTLE}, box-shadow 160ms ${MOTION_EASE_GENTLE}`,
            whiteSpace:"nowrap",
            animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 320, 130 + index * 28),
          }}
          onMouseEnter={e=>{if(cat!==c){e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 8px 18px rgba(124,111,247,0.12)";}}}
          onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.boxShadow="none";}}>{c}</button>
        ))}
      </div>

      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginBottom:12,flexWrap:"wrap",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 150)}}>
        <div style={{fontSize:12,color:t.muted,fontWeight:600}}>{animatedResultsCount} foods found</div>
        <div style={{
          fontSize:11,fontWeight:700,padding:"6px 10px",borderRadius:99,
          background:referenceDbStatus==="ready"?"rgba(16,185,129,0.14)":referenceDbStatus==="loading"?"rgba(124,111,247,0.14)":"rgba(148,163,184,0.16)",
          color:referenceDbStatus==="ready"?"#10b981":referenceDbStatus==="loading"?"#7c6ff7":"#94a3b8",
          animation:referenceDbStatus==="loading" && !prefersReducedMotion ? `softPulse 1.6s ${MOTION_EASE_GENTLE} infinite` : "none",
        }}>
          {referenceDbStatus==="ready"?"Live MongoDB food database connected":referenceDbStatus==="loading"?"Connecting to food database...":"Using built-in food library"}
        </div>
      </div>

      {/* Food List */}
      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {filtered.map((food, index)=>(
          <div key={food.id} style={{
            background:t.card,borderRadius:18,padding:"14px 18px",
            display:"flex",alignItems:"center",gap:14,
            border:`1px solid ${t.border}`,
            transition:prefersReducedMotion ? "none" : `border-color 180ms ${MOTION_EASE_GENTLE}, transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
            cursor:"pointer",
            animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 320, index * 32),
          }}
          onClick={()=>setNutrFood({ ...normalizeFoodRecord(food), ...food })}
          onMouseEnter={e=>{e.currentTarget.style.borderColor="#7c6ff7";e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 18px 30px rgba(15,23,42,0.08)";}}
          onMouseLeave={e=>{e.currentTarget.style.borderColor=t.border;e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.boxShadow="none";}}>
            <div style={{width:46,height:46,borderRadius:14,background:"rgba(124,111,247,0.08)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0}}>
              {food.emoji||"🍽️"}
            </div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontWeight:700,fontSize:15,color:t.text}}>{food.name}</div>
              {food.hasCompleteMacros === false ? (
                <div style={{fontSize:12,color:t.muted,marginTop:3,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
                  <span style={{color:"#f59e0b",fontWeight:700}}>Calories only</span>
                  <span>Per {food.srv}{food.unit}</span>
                  <span style={{color:"#7c6ff7",fontWeight:600}}>· live reference DB</span>
                </div>
              ) : food.macrosEstimated === true ? (
                <div style={{fontSize:12,color:t.muted,marginTop:3,display:"flex",gap:12,flexWrap:"wrap"}}>
                  <span>P: {food.pro}g</span>
                  <span>C: {food.carb}g</span>
                  <span>F: {food.fat}g</span>
                  <span style={{color:isRecipeImportFood(food)?"#f97316":food.source==="ai-scan"?"#a855f7":"#0ea5e9",fontWeight:700}}>
                    {isRecipeImportFood(food)
                      ? "· imported recipe estimate"
                      : food.source === "ai-scan"
                        ? food.scanMatchedFoodName
                          ? "· AI scan matched to food DB"
                          : "· AI scan estimate"
                        : "· estimated from reference DB"}
                  </span>
                </div>
              ) : (
                <div style={{fontSize:12,color:t.muted,marginTop:3,display:"flex",gap:12,flexWrap:"wrap"}}>
                  <span>P: {food.pro}g</span>
                  <span>C: {food.carb}g</span>
                  <span>F: {food.fat}g</span>
                  <span style={{color:"#7c6ff7",fontWeight:600}}>· tap for full details</span>
                </div>
              )}
            </div>
            <div style={{textAlign:"right",flexShrink:0,marginRight:12}}>
              <div style={{fontSize:20,fontWeight:800,color:"#f59e0b",fontFamily:"'DM Sans',sans-serif"}}>{food.cal}</div>
              <div style={{fontSize:11,color:t.muted}}>kcal</div>
            </div>
            <button onClick={e=>{e.stopPropagation();setSelected(food);}} style={{
              width:40,height:40,borderRadius:13,border:"none",background:"linear-gradient(135deg,#7c6ff7,#a78bfa)",
              display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,
              boxShadow:"0 4px 14px rgba(124,111,247,0.4)",
              transition:prefersReducedMotion ? "none" : `transform 160ms ${MOTION_EASE_GENTLE}, box-shadow 160ms ${MOTION_EASE_GENTLE}`,
            }}
            onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-1px) scale(1.05)";e.currentTarget.style.boxShadow="0 10px 22px rgba(124,111,247,0.28)";}}
            onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0) scale(1)";e.currentTarget.style.boxShadow="0 4px 14px rgba(124,111,247,0.4)";}}>
              <Plus size={18} color="#fff"/>
            </button>
          </div>
        ))}
      </div>

      {nutrFood && <NutritionModal food={nutrFood} onClose={()=>setNutrFood(null)} onAdd={f=>setSelected(f)}/>}

      {selected && <AddFoodModal food={selected} onClose={()=>setSelected(null)}/>}
      {showAI && (
        <AIModal
          onClose={()=>setShowAI(false)}
          onResult={food=>{setExtraFoods(p=>[...p,food]);setSelected(food);}}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// MEAL TRACKER
// ─────────────────────────────────────────────
function MealSection({type, items}) {
  const {removeFood, foods, user, mealTwinLookup, generateMealTwins} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [open, setOpen] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const tot = items.reduce((s,i)=>s+i.cal,0);
  const mealProtein = round1(items.reduce((sum, item) => sum + (Number(item.pro) || 0), 0));
  const mealCarbs = round1(items.reduce((sum, item) => sum + (Number(item.carb) || 0), 0));
  const mealFat = round1(items.reduce((sum, item) => sum + (Number(item.fat) || 0), 0));
  const mealTwinState = mealTwinLookup[type] || {};
  const twinResult = mealTwinState.data;
  const handleRemove = (itemId) => {
    if (removingId === itemId) return;
    if (prefersReducedMotion) {
      removeFood(type, itemId);
      return;
    }

    setRemovingId(itemId);
    window.setTimeout(() => {
      removeFood(type, itemId);
      setRemovingId(null);
    }, 180);
  };
  const handleGenerateTwins = async (event) => {
    event.stopPropagation();
    if (!items.length) return;

    const mealName = items.slice(0, 2).map((item) => item.name).join(" + ");
    const estimatedFiber = round1(Math.max(2, (mealCarbs / 14)));
    const estimatedSatFat = round1(Math.max(1.5, mealFat * 0.33));
    const estimatedSodium = Math.round(Math.max(350, tot * 1.7));
    const inferredCostTier = inferCostTierFromMeal(items, user);
    const inferredSkillLevel = inferSkillLevelFromMeal(items, user);

    await generateMealTwins(type, {
      meal_name: mealName || `${type} meal`,
      estimated_kcal: Math.round(tot),
      macros: {
        protein_g: mealProtein,
        carbs_g: mealCarbs,
        fat_g: mealFat,
        fiber_g: estimatedFiber,
        sat_fat_g: estimatedSatFat,
        sodium_mg: estimatedSodium,
      },
      prep_time_min: 10,
      user_skill_level: inferredSkillLevel,
      cost_tier: inferredCostTier,
      taste_profile: inferTasteProfileFromMealName(mealName),
      indian_context: true,
    });
  };
  const icons = {breakfast:"☀️",lunch:"🌤️",dinner:"🌙",snacks:"🍎"};
  return (
    <div style={{background:t.card,borderRadius:22,border:`1px solid ${t.border}`,overflow:"hidden",marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420)}}>
      <div onClick={()=>setOpen(p=>!p)} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 20px",cursor:"pointer"}}>
        <div style={{display:"flex",alignItems:"center",gap:14}}>
          <span style={{fontSize:26}}>{icons[type]}</span>
          <div>
            <div style={{fontWeight:800,fontSize:16,color:t.text,textTransform:"capitalize"}}>{type}</div>
            <div style={{fontSize:12,color:t.muted,marginTop:2}}>{items.length} items · {tot} kcal</div>
          </div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <button
            onClick={handleGenerateTwins}
            disabled={!items.length || mealTwinState.loading}
            style={{
              padding:"8px 10px",borderRadius:10,border:"none",
              background:!items.length?"rgba(148,163,184,0.2)":"rgba(16,185,129,0.14)",
              color:!items.length?t.muted:"#10b981",
              display:"flex",alignItems:"center",gap:6,cursor:!items.length?"not-allowed":"pointer",
              fontSize:11,fontWeight:800,
            }}
            title="Generate a better nutritional twin for this meal"
          >
            {mealTwinState.loading ? <Loader2 size={14}/> : <Sparkles size={14}/>}
            Better Twin
          </button>
          <button onClick={e=>{e.stopPropagation();setAddModal(true);}} style={{
            width:34,height:34,borderRadius:10,border:"none",background:"rgba(124,111,247,0.1)",
            display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",
          }}>
            <Plus size={16} color="#7c6ff7"/>
          </button>
          <ChevronDown size={18} color={t.muted} style={{transform:open?"rotate(180deg)":"rotate(0)",transition:prefersReducedMotion?"none":`transform 220ms ${MOTION_EASE_GENTLE}`}}/>
        </div>
      </div>
      {twinResult && twinResult.twins?.length > 0 && (
        <div style={{padding:"0 20px 16px",borderTop:`1px solid ${t.border}`,background:t.card2}}>
          <div style={{fontSize:11,fontWeight:800,color:"#10b981",letterSpacing:0.3,textTransform:"uppercase",margin:"12px 0 10px"}}>
            Nutri Twin Suggestions
          </div>
          <div style={{display:"grid",gap:10}}>
            {twinResult.twins.map((twin, idx) => (
              <div key={`${twin.name}-${idx}`} style={{padding:12,borderRadius:12,background:t.card,border:`1px solid ${t.border}`}}>
                <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start"}}>
                  <div>
                    <div style={{fontSize:14,fontWeight:800,color:t.text}}>{twin.name}</div>
                    <div style={{fontSize:12,color:t.muted,marginTop:3}}>
                      {twin.kcal} kcal · P:{twin.protein_g}g · Fiber:{twin.fiber_g}g · {twin.prep_time_min} min
                    </div>
                  </div>
                  <div style={{fontSize:11,fontWeight:800,color:"#7c6ff7",background:"rgba(124,111,247,0.12)",padding:"4px 8px",borderRadius:99}}>
                    Taste {twin.taste_match_score}
                  </div>
                </div>
                <div style={{fontSize:12,color:"#10b981",fontWeight:700,marginTop:7}}>{twin.delta_summary}</div>
                <div style={{fontSize:12,color:t.muted,marginTop:6,lineHeight:1.35}}>{twin.why_better}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {mealTwinState.error && (
        <div style={{padding:"0 20px 12px",fontSize:12,color:"#ef4444"}}>{mealTwinState.error}</div>
      )}
      <div style={{display:"grid",gridTemplateRows:open?"1fr":"0fr",transition:prefersReducedMotion?"none":`grid-template-rows 280ms ${MOTION_EASE_SMOOTH}`}}>
        <div style={{borderTop:`1px solid ${t.border}`,overflow:"hidden"}}>
          {items.length===0 ? (
            <div style={{padding:"24px",textAlign:"center",color:t.muted,fontSize:13}}>
              No items yet · Tap + to add food
            </div>
          ) : items.map((item, index)=>(
            <div key={item.id} style={{
              display:"flex",alignItems:"center",gap:14,padding:"13px 20px",
              borderBottom:`1px solid ${t.border}`,transition:`background 120ms ${MOTION_EASE_GENTLE}, opacity 180ms ${MOTION_EASE_GENTLE}, transform 180ms ${MOTION_EASE_GENTLE}`,
              opacity:removingId===item.id?0:1,
              transform:removingId===item.id?"translateX(12px) scale(0.98)":"translateX(0) scale(1)",
              animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 320, index * 36),
            }}
            onMouseEnter={e=>e.currentTarget.style.background=t.card2}
            onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontWeight:700,fontSize:14,color:t.text}}>{item.name}</div>
                <div style={{fontSize:12,color:t.muted,marginTop:2}}>{item.qty}{item.unit} · P:{item.pro}g C:{item.carb}g F:{item.fat}g</div>
              </div>
              <div style={{fontWeight:700,fontSize:15,color:t.text,flexShrink:0}}>{item.cal} kcal</div>
              <button onClick={()=>handleRemove(item.id)} style={{
                width:32,height:32,borderRadius:10,border:"none",background:"rgba(239,68,68,0.1)",
                display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",flexShrink:0,
              }}>
                <Trash2 size={14} color="#ef4444"/>
              </button>
            </div>
          ))}
        </div>
      </div>
      {addModal && <AddFoodModal food={foods[0]} defaultMeal={type} onClose={()=>setAddModal(false)}/>}
    </div>
  );
}

function MealTracker() {
  const {meals, totCal, goal, totMacros} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const animatedTotalCalories = useAnimatedNumber(totCal, 620);
  return (
    <div style={{padding:"28px 24px 100px",maxWidth:960,margin:"0 auto",fontFamily:"'DM Sans',sans-serif"}}>
      <TopBar title="Meal Tracker"/>
      <div style={{background:t.card,borderRadius:22,padding:22,marginTop:24,marginBottom:20,border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 460)}}>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:10}}>
          <span style={{fontSize:14,fontWeight:700,color:t.text}}>Daily Progress</span>
          <span style={{fontSize:14,fontWeight:800,color:"#7c6ff7"}}>{animatedTotalCalories} / {goal} kcal</span>
        </div>
        <div style={{height:10,background:t.border,borderRadius:99,overflow:"hidden"}}>
          <div style={{
            height:"100%",borderRadius:99,width:"100%",
            background:"linear-gradient(90deg,#7c6ff7,#e86ef3)",
            transform:`scaleX(${Math.min((totCal/goal)*100,100) / 100})`,
            transformOrigin:"left center",
            transition:prefersReducedMotion ? "none" : `transform 820ms ${MOTION_EASE_SMOOTH}`,
          }}/>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12,marginTop:16}}>
          {[{l:"Protein",v:totMacros.pro,c:"#6366f1"},{l:"Carbs",v:totMacros.carb,c:"#10b981"},{l:"Fat",v:totMacros.fat,c:"#f59e0b"}].map(m=>(
            <div key={m.l} style={{textAlign:"center",background:t.card2,borderRadius:14,padding:"12px 8px",border:`1px solid ${t.border}`}}>
              <div style={{fontSize:22,fontWeight:800,color:m.c,fontFamily:"'DM Sans',sans-serif"}}>{m.v}g</div>
              <div style={{fontSize:12,color:t.muted,marginTop:2}}>{m.l}</div>
            </div>
          ))}
        </div>
      </div>
      <VoiceInput/>
      {["breakfast","lunch","dinner","snacks"].map(mt=>(
        <MealSection key={mt} type={mt} items={meals[mt]}/>
      ))}
    </div>
  );
}

function GutGardenPage() {
  const { meals, water, history } = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const garden = useMemo(() => buildGutGardenFromMeals(meals, water, history), [meals, water, history]);
  const [selectedPlantKey, setSelectedPlantKey] = useState(null);
  const [timelineScrub, setTimelineScrub] = useState(6);
  const [biomePulse, setBiomePulse] = useState(false);
  const prevDiversityRef = useRef(garden.diversityScore);
  const rainRewardActive = garden.estimatedFiber >= 24 || garden.diversityScore >= 72;
  const lowGardenMode = garden.gutBalanceScore < 48 || garden.processedHits >= 2;
  const milestoneBurst = garden.streak >= 7;
  const atmosphereTone = garden.energyIndex >= 72 ? "bright" : garden.moodIndex >= 55 ? "calm" : "dim";
  const biomeName = garden.diversityScore >= 78 ? "Tropical Bloom Biome" : garden.diversityScore >= 58 ? "Balanced Forest Biome" : "Recovery Meadow Biome";
  const biomeBackground = garden.diversityScore >= 78
    ? "radial-gradient(circle at 18% 18%, rgba(34,197,94,0.28), transparent 44%), radial-gradient(circle at 82% 0%, rgba(56,189,248,0.2), transparent 36%), linear-gradient(160deg, #0b3d2f, #145b44 54%, #1f7a58)"
    : garden.diversityScore >= 58
      ? "radial-gradient(circle at 20% 20%, rgba(163,230,53,0.18), transparent 38%), radial-gradient(circle at 80% 8%, rgba(34,211,238,0.14), transparent 34%), linear-gradient(160deg, #0f3320, #163c28 48%, #1c4630)"
      : "radial-gradient(circle at 14% 16%, rgba(148,163,184,0.18), transparent 38%), radial-gradient(circle at 82% 8%, rgba(113,113,122,0.16), transparent 34%), linear-gradient(160deg, #1a2a24, #24342e 48%, #2d3e36)";
  const butterflies = useMemo(() => Array.from({ length: garden.diversityScore >= 65 ? 4 : 2 }, (_, index) => ({
    id: index,
    left: 16 + index * 18,
    delay: index * 0.8,
    duration: 7 + index * 1.1,
  })), [garden.diversityScore]);
  const rainDrops = useMemo(() => Array.from({ length: rainRewardActive ? 18 : 0 }, (_, index) => ({
    id: index,
    left: 4 + (index * 5.1) % 94,
    delay: (index % 9) * 0.17,
    duration: 1.2 + (index % 4) * 0.22,
  })), [rainRewardActive]);
  const timeline = [...history].slice(-7).map((day, index) => ({
    day: day.day || `D${index + 1}`,
    score: Math.max(24, Math.min(96, Math.round((day.protein || 0) * 0.7 + (day.carbs || 0) * 0.2 - (day.fat || 0) * 0.35))),
    summary: `${Math.round(day.calories || 0)} kcal · P${Math.round(day.protein || 0)} C${Math.round(day.carbs || 0)} F${Math.round(day.fat || 0)}`,
  }));
  const safeScrubIndex = Math.max(0, Math.min(timeline.length - 1, timelineScrub));
  const selectedTimelinePoint = timeline[safeScrubIndex] || null;
  const selectedPlant = (garden.species.length ? garden.species : GUT_GARDEN_SPECIES.slice(0, 3))
    .find((plant) => plant.key === selectedPlantKey) || null;

  useEffect(() => {
    const diff = garden.diversityScore - prevDiversityRef.current;
    if (diff >= 8 && !prefersReducedMotion) {
      setBiomePulse(true);
      const timer = window.setTimeout(() => setBiomePulse(false), 980);
      prevDiversityRef.current = garden.diversityScore;
      return () => window.clearTimeout(timer);
    }

    prevDiversityRef.current = garden.diversityScore;
    return undefined;
  }, [garden.diversityScore, prefersReducedMotion]);

  useEffect(() => {
    if (!timeline.length) return;
    setTimelineScrub((prev) => Math.max(0, Math.min(timeline.length - 1, prev)));
  }, [timeline.length]);

  return (
    <div style={{ padding:"28px 24px 100px", maxWidth:1080, margin:"0 auto", fontFamily:"'DM Sans',sans-serif" }}>
      <TopBar title="Gut Garden" />

      <div style={{
        marginTop:24,
        borderRadius:30,
        padding:"24px 24px 20px",
        border:`1px solid color-mix(in oklab, ${t.border} 76%, #1B5E20 24%)`,
        background:biomeBackground,
        boxShadow:"0 28px 60px rgba(11,24,18,0.36)",
        color:"#e8ffe9",
        animation:getMotionAnimation(prefersReducedMotion, "heroRiseIn", 580),
        transition:prefersReducedMotion ? "none" : `background 760ms ${MOTION_EASE_SMOOTH}, box-shadow 480ms ${MOTION_EASE_SMOOTH}`,
      }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:18, flexWrap:"wrap" }}>
          <div style={{ maxWidth:560 }}>
            <div style={{ fontSize:12, fontWeight:800, letterSpacing:0.8, textTransform:"uppercase", opacity:0.78 }}>Your gut, visualized as a living world</div>
            <div style={{ fontSize:34, fontWeight:900, letterSpacing:-1.2, marginTop:6, fontFamily:"'Manrope','DM Sans',sans-serif" }}>
              {garden.stage} Ecosystem
            </div>
            <div style={{ fontSize:13, marginTop:8, lineHeight:1.55, color:"rgba(232,255,233,0.85)", maxWidth:68 + "ch" }}>
              Feed your bacteria, grow your world. Fiber diversity, consistency, and hydration now shape this ecosystem in real time.
            </div>
            <div style={{ marginTop:10, display:"inline-flex", alignItems:"center", gap:8, fontSize:11, fontWeight:800, color:"rgba(220,252,231,0.9)", background:"rgba(6,28,14,0.42)", border:"1px solid rgba(220,252,231,0.22)", borderRadius:999, padding:"5px 11px" }}>
              <span style={{ width:6, height:6, borderRadius:"50%", background:"#86efac" }} />
              {biomeName}
            </div>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3, minmax(88px, 1fr))", gap:10, minWidth:280 }}>
            {[
              { label:"Gut Score", value:garden.gutBalanceScore, tint:"#86efac" },
              { label:"Mood", value:garden.moodIndex, tint:"#22d3ee" },
              { label:"Energy", value:garden.energyIndex, tint:"#facc15" },
            ].map((metric) => (
              <div key={metric.label} style={{ background:"rgba(5,18,11,0.35)", borderRadius:14, padding:"10px 10px 12px", border:"1px solid rgba(232,255,233,0.14)" }}>
                <div style={{ fontSize:10, textTransform:"uppercase", letterSpacing:0.55, opacity:0.74 }}>{metric.label}</div>
                <div style={{ fontSize:22, fontWeight:900, marginTop:4, color:metric.tint }}>{metric.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{
          marginTop:20,
          position:"relative",
          borderRadius:22,
          minHeight:250,
          overflow:"hidden",
          border:"1px solid rgba(232,255,233,0.16)",
          background:"linear-gradient(180deg, rgba(21,78,44,0.45) 0%, rgba(9,36,22,0.65) 100%)",
          filter:lowGardenMode ? "saturate(0.78) brightness(0.9)" : rainRewardActive ? "saturate(1.08) brightness(1.03)" : "none",
          transition:prefersReducedMotion ? "none" : `filter 420ms ${MOTION_EASE_SMOOTH}`,
        }}>
          {biomePulse && !prefersReducedMotion && (
            <div style={{
              position:"absolute",
              inset:0,
              background:"radial-gradient(circle at 50% 50%, rgba(251,191,36,0.2), transparent 52%)",
              animation:"biomeMorphFlash 920ms ease-out",
              pointerEvents:"none",
            }} />
          )}
          {atmosphereTone === "bright" && (
            <div style={{
              position:"absolute", inset:0,
              background:"radial-gradient(circle at 68% 0%, rgba(250,204,21,0.18), transparent 42%)",
              pointerEvents:"none",
              animation:prefersReducedMotion ? "none" : "lightDrift 5.6s ease-in-out infinite",
            }} />
          )}
          {atmosphereTone === "dim" && (
            <div style={{ position:"absolute", inset:0, background:"rgba(8,18,18,0.18)", pointerEvents:"none" }} />
          )}
          <div style={{ position:"absolute", inset:0, background:"radial-gradient(circle at 50% 120%, rgba(163,230,53,0.3), transparent 58%)" }} />
          <div style={{ position:"absolute", left:0, right:0, bottom:0, height:84, background:"linear-gradient(180deg, rgba(25,90,48,0.2), rgba(16,64,35,0.8))" }} />
          {rainDrops.map((drop) => (
            <span
              key={`rain-${drop.id}`}
              style={{
                position:"absolute",
                top:-24,
                left:`${drop.left}%`,
                width:2,
                height:20,
                borderRadius:99,
                background:"linear-gradient(180deg, rgba(187,247,255,0.1), rgba(125,211,252,0.9))",
                opacity:0.7,
                animation:prefersReducedMotion ? "none" : `rainFall ${drop.duration}s linear ${drop.delay}s infinite`,
                pointerEvents:"none",
              }}
            />
          ))}
          {butterflies.map((fly) => (
            <span
              key={`fly-${fly.id}`}
              style={{
                position:"absolute",
                left:`${fly.left}%`,
                top:28 + (fly.id % 2) * 18,
                fontSize:14,
                opacity:0.8,
                animation:prefersReducedMotion ? "none" : `butterflyFloat ${fly.duration}s ease-in-out ${fly.delay}s infinite`,
                pointerEvents:"none",
              }}
            >
              🦋
            </span>
          ))}
          {(garden.species.length ? garden.species : GUT_GARDEN_SPECIES.slice(0, 3)).slice(0, 6).map((plant, index) => {
            const left = 12 + index * 15;
            const level = plant.level || 26;
            const scale = 0.75 + level / 145;
            return (
              <div
                key={plant.key || `${plant.label}-${index}`}
                style={{
                  position:"absolute",
                  left:`${Math.min(88, left)}%`,
                  bottom:24 + (index % 2) * 6,
                  transform:`translateX(-50%) scale(${scale})`,
                  transformOrigin:"center bottom",
                  animation:prefersReducedMotion ? "none" : `plantGrowIn 680ms ${index * 110}ms var(--ease-smooth) both`,
                }}
              >
                <button
                  onClick={() => setSelectedPlantKey(plant.key)}
                  style={{
                    border:"none",
                    background:"transparent",
                    color:"#eaffea",
                    textAlign:"center",
                    cursor:"pointer",
                    transformOrigin:"center bottom",
                    animation:prefersReducedMotion ? "none" : `gardenSway ${4 + index * 0.55}s ease-in-out ${260 + index * 120}ms infinite`,
                    willChange:"transform",
                    opacity:lowGardenMode ? 0.84 : 1,
                    transition:prefersReducedMotion ? "none" : `opacity 320ms ${MOTION_EASE_GENTLE}`,
                  }}
                >
                  <div style={{
                    fontSize:34,
                    animation:prefersReducedMotion ? "none" : `petalPulse ${2.8 + index * 0.2}s ease-in-out ${500 + index * 70}ms infinite`,
                  }}>
                    {plant.emoji || "🌱"}
                  </div>
                  <div style={{ fontSize:10, fontWeight:800, marginTop:1, whiteSpace:"nowrap", color:plant.color || "#86efac" }}>{plant.bacteria || "flora"}</div>
                </button>
              </div>
            );
          })}
          {garden.processedHits > 0 && (
            <div style={{ position:"absolute", right:18, bottom:14, fontSize:12, fontWeight:700, color:"#fda4af", background:"rgba(80,16,24,0.5)", padding:"6px 10px", borderRadius:999 }}>
              {garden.processedHits} weed patch{garden.processedHits > 1 ? "es" : ""} detected
            </div>
          )}
          {!!garden.unlocks.length && (
            <div style={{ position:"absolute", left:18, top:14, display:"flex", flexWrap:"wrap", gap:8 }}>
              {garden.unlocks.map((item) => (
                <span key={item} style={{ fontSize:11, fontWeight:800, color:"#dcfce7", background:"rgba(20,83,45,0.62)", border:"1px solid rgba(187,247,208,0.28)", borderRadius:999, padding:"5px 10px" }}>
                  ✨ {item}
                </span>
              ))}
            </div>
          )}
          {milestoneBurst && (
            <div style={{
              position:"absolute",
              right:18,
              top:14,
              fontSize:11,
              fontWeight:900,
              letterSpacing:0.2,
              color:"#fef3c7",
              background:"rgba(120,53,15,0.45)",
              border:"1px solid rgba(251,191,36,0.35)",
              borderRadius:999,
              padding:"6px 10px",
              animation:prefersReducedMotion ? "none" : "achievementBloom 1.3s ease-out",
            }}>
              ✨ 7-day streak bloom unlocked
            </div>
          )}
        </div>
      </div>

      {selectedPlant && (
        <div style={{
          marginTop:14,
          background:t.card,
          borderRadius:20,
          border:`1px solid ${t.border}`,
          padding:"14px 16px",
          display:"grid",
          gridTemplateColumns:"1.1fr 0.9fr",
          gap:14,
          animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 300),
        }}>
          <div>
            <div style={{ fontSize:12, fontWeight:800, letterSpacing:0.45, textTransform:"uppercase", color:t.muted }}>Plant Detail</div>
            <div style={{ fontSize:20, fontWeight:900, color:t.text, marginTop:4 }}>{selectedPlant.emoji} {selectedPlant.label}</div>
            <div style={{ fontSize:13, color:t.muted, marginTop:6, lineHeight:1.5 }}>
              Bacteria: <strong style={{ color:t.text }}>{selectedPlant.bacteria}</strong> · Growth level: <strong style={{ color:t.text }}>{Math.round(selectedPlant.level)}%</strong>
            </div>
            <div style={{ fontSize:13, color:t.muted, marginTop:7, lineHeight:1.45 }}>
              {selectedPlant.moodLink}. Food hits today: {selectedPlant.hits || 0}. Add similar foods for 14 days to strengthen this cluster.
            </div>
          </div>
          <div style={{ background:t.card2, border:`1px solid ${t.border}`, borderRadius:14, position:"relative", overflow:"hidden", minHeight:108 }}>
            <div style={{ position:"absolute", inset:0, background:"radial-gradient(circle at 30% 30%, rgba(56,189,248,0.16), transparent 56%)" }} />
            {Array.from({ length: 18 }).map((_, idx) => (
              <span
                key={`particle-${idx}`}
                style={{
                  position:"absolute",
                  left:`${8 + (idx * 5) % 84}%`,
                  top:`${10 + (idx % 6) * 13}%`,
                  width:6,
                  height:6,
                  borderRadius:"50%",
                  background:idx % 2 ? "rgba(96,165,250,0.9)" : "rgba(192,132,252,0.85)",
                  opacity:0.8,
                  animation:prefersReducedMotion ? "none" : `microbeFloat ${2.3 + (idx % 4) * 0.35}s ease-in-out ${idx * 0.08}s infinite`,
                }}
              />
            ))}
          </div>
        </div>
      )}

      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(260px, 1fr))", gap:14, marginTop:16 }}>
        <StatCard title="Fiber Score" value={Math.round(garden.estimatedFiber)} unit="g" accent="#84cc16" sub={`${garden.uniqueFoods} unique foods today`} icon={<Leaf size={18} color="#84cc16" />} progress={Math.min(garden.estimatedFiber / 32, 1)} />
        <StatCard title="Diversity" value={garden.diversityScore} unit="/100" accent="#22d3ee" sub={`${garden.species.length || 1} active bacterial clusters`} icon={<Sparkles size={18} color="#22d3ee" />} progress={garden.diversityScore / 100} />
        <StatCard title="Streak" value={garden.streak} unit="days" accent="#facc15" sub={garden.streak >= 7 ? "Garden glow active" : "Reach 7 for glow unlock"} icon={<Flame size={18} color="#facc15" />} progress={Math.min(garden.streak / 14, 1)} />
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"1.05fr 1fr", gap:14, marginTop:16 }}>
        <div style={{ background:t.card, borderRadius:22, border:`1px solid ${t.border}`, padding:"18px 18px 16px" }}>
          <div style={{ fontSize:14, fontWeight:900, color:t.text }}>Microbiome Intelligence</div>
          <div style={{ fontSize:12, color:t.muted, marginTop:4 }}>Estimated bacteria dominance from food patterns</div>
          <div style={{ marginTop:12, display:"grid", gap:10 }}>
            {(garden.topBacteria.length ? garden.topBacteria : [{ name:"Bifidobacterium", level:38, hint:"Add oats + banana for 14 days to improve this cluster." }]).map((strain) => (
              <div key={strain.name} style={{ background:t.card2, border:`1px solid ${t.border}`, borderRadius:14, padding:"11px 12px" }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12 }}>
                  <div style={{ fontSize:13, fontWeight:800, color:t.text }}>{strain.name}</div>
                  <div style={{ fontSize:12, fontWeight:800, color:"#16a34a" }}>{Math.round(strain.level)}%</div>
                </div>
                <div style={{ marginTop:8, height:7, borderRadius:999, background:t.border, overflow:"hidden" }}>
                  <div style={{ height:"100%", borderRadius:999, width:`${Math.max(8, Math.min(100, strain.level))}%`, background:"linear-gradient(90deg,#4ade80,#22d3ee)", transition:prefersReducedMotion ? "none" : `width 520ms ${MOTION_EASE_SMOOTH}` }} />
                </div>
                <div style={{ fontSize:12, color:t.muted, marginTop:7 }}>{strain.hint}</div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ background:t.card, borderRadius:22, border:`1px solid ${t.border}`, padding:"18px 18px 16px" }}>
          <div style={{ fontSize:14, fontWeight:900, color:t.text }}>Mood + Energy Link</div>
          <div style={{ fontSize:12, color:t.muted, marginTop:4 }}>Gut-brain axis estimation from your current intake</div>
          <div style={{ display:"grid", gap:10, marginTop:12 }}>
            {[
              { label:"Mood Index", value:garden.moodIndex, insight:garden.moodIndex < 55 ? "Low diversity may be impacting calm mood." : "Your microbiome pattern supports emotional stability." },
              { label:"Energy Index", value:garden.energyIndex, insight:garden.energyIndex < 55 ? "Add fermented food + complex carbs for steadier output." : "Fuel timing and diversity look solid for sustained energy." },
              { label:"Gut Balance", value:garden.gutBalanceScore, insight:garden.gutBalanceScore < 60 ? "Increase fiber diversity for 7 days to restore bloom." : "You are in a strong growth cycle. Keep consistency high." },
            ].map((card) => (
              <div key={card.label} style={{ padding:"10px 12px", borderRadius:13, background:t.card2, border:`1px solid ${t.border}` }}>
                <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10 }}>
                  <div style={{ fontSize:12, fontWeight:800, color:t.text }}>{card.label}</div>
                  <div style={{ fontSize:12, fontWeight:900, color:card.value >= 70 ? "#16a34a" : card.value >= 50 ? "#eab308" : "#ef4444" }}>{card.value}/100</div>
                </div>
                <div style={{ fontSize:12, color:t.muted, marginTop:5, lineHeight:1.45 }}>{card.insight}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ marginTop:16, background:t.card, borderRadius:22, border:`1px solid ${t.border}`, padding:"16px 18px" }}>
        <div style={{ fontSize:14, fontWeight:900, color:t.text }}>Progress Timeline · Last 7 Days</div>
        {!!timeline.length && (
          <div style={{ marginTop:10, background:t.card2, border:`1px solid ${t.border}`, borderRadius:12, padding:"10px 12px" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12 }}>
              <div style={{ fontSize:12, fontWeight:800, color:t.text }}>Time-lapse Scrub</div>
              <div style={{ fontSize:11, color:t.muted }}>
                {selectedTimelinePoint ? `${selectedTimelinePoint.day} · ${selectedTimelinePoint.summary}` : "No timeline data"}
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0, timeline.length - 1)}
              value={safeScrubIndex}
              onChange={(event) => setTimelineScrub(Number(event.target.value))}
              style={{ width:"100%", marginTop:8, accentColor:"#22c55e" }}
            />
          </div>
        )}
        <div style={{ marginTop:10, display:"grid", gridTemplateColumns:"repeat(7,minmax(0,1fr))", gap:10 }}>
          {timeline.map((point, index) => (
            <div key={point.day} style={{ textAlign:"center" }}>
              <div style={{ height:76, borderRadius:12, background:t.card2, border:`1px solid ${t.border}`, display:"flex", alignItems:"flex-end", justifyContent:"center", paddingBottom:8 }}>
                <div style={{
                  width:index === safeScrubIndex ? 26 : 22,
                  borderRadius:8,
                  height:`${Math.max(16, point.score * 0.62)}%`,
                  background:index === safeScrubIndex ? "linear-gradient(180deg,#22d3ee,#16a34a)" : "linear-gradient(180deg,#86efac,#16a34a)",
                  boxShadow:index === safeScrubIndex ? "0 0 0 4px rgba(34,211,238,0.16)" : "none",
                  transition:prefersReducedMotion ? "none" : `height 520ms ${MOTION_EASE_SMOOTH}, width 280ms ${MOTION_EASE_GENTLE}, box-shadow 280ms ${MOTION_EASE_GENTLE}`,
                }} />
              </div>
              <div style={{ marginTop:6, fontSize:11, color:index === safeScrubIndex ? "#22c55e" : t.muted, fontWeight:index === safeScrubIndex ? 800 : 600 }}>{point.day}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop:16, background:t.card, borderRadius:22, border:`1px solid ${t.border}`, padding:"16px 18px" }}>
        <div style={{ fontSize:14, fontWeight:900, color:t.text }}>AI Gut Coach</div>
        <div style={{ marginTop:10, display:"grid", gap:8 }}>
          {garden.recommendations.map((tip) => (
            <div key={tip} style={{ fontSize:13, color:t.text, background:t.card2, border:`1px solid ${t.border}`, borderRadius:12, padding:"10px 12px" }}>
              {tip}
            </div>
          ))}
        </div>
        <div style={{ marginTop:12, fontSize:11, color:t.muted }}>
          This is an AI-based estimation, not a medical diagnosis.
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// HISTORY
// ─────────────────────────────────────────────
function HistoryPage() {
  const {history, dark} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [sel, setSel] = useState(null);
  const avgCalories = Math.round(history.reduce((s,d)=>s+d.calories,0)/history.length);
  const daysOnTrack = history.filter(d=>Math.abs(d.calories-d.goal)/d.goal<0.15).length;
  const animatedAvgCalories = useAnimatedNumber(avgCalories, 560);
  const animatedDaysOnTrack = useAnimatedNumber(daysOnTrack, 520);
  const animatedTotalLogged = useAnimatedNumber(history.length, 440);
  const getStatus = (cal,goal) => {
    const r = cal/goal;
    if(r<0.85) return {l:"Under",c:"#38bdf8",bg:"rgba(56,189,248,0.1)"};
    if(r>1.15) return {l:"Over",c:"#ef4444",bg:"rgba(239,68,68,0.1)"};
    return {l:"On Track",c:"#10b981",bg:"rgba(16,185,129,0.1)"};
  };
  return (
    <div style={{padding:"28px 24px 100px",maxWidth:960,margin:"0 auto",fontFamily:"'DM Sans',sans-serif",animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 440)}}>
      <TopBar title="History"/>

      <div style={{background:t.card,borderRadius:24,padding:24,marginTop:24,border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 70)}}>
        <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:"0 0 20px"}}>7-Day Overview</h3>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={history} barSize={32}>
            <defs>
              <linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7c6ff7"/>
                <stop offset="100%" stopColor="#e86ef3"/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={dark?"#1e1e30":"#f0f0ff"} vertical={false}/>
            <XAxis dataKey="day" tick={{fontSize:11,fill:t.muted,fontFamily:"'DM Sans',sans-serif"}} axisLine={false} tickLine={false}/>
            <YAxis hide/>
            <Tooltip contentStyle={{background:t.card,border:`1px solid ${t.border}`,borderRadius:12,color:t.text,fontFamily:"'DM Sans',sans-serif"}} formatter={v=>[`${v} kcal`]}/>
            <Bar dataKey="calories" fill="url(#bg2)" radius={[10,10,0,0]} isAnimationActive={!prefersReducedMotion} animationDuration={720} animationBegin={80}/>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14,marginTop:16}}>
        {[
          {l:"Avg Calories",v:animatedAvgCalories,u:"kcal",c:"#f59e0b"},
          {l:"Days on Track",v:animatedDaysOnTrack,u:"/ 7",c:"#10b981"},
          {l:"Total Logged",v:animatedTotalLogged,u:"days",c:"#7c6ff7"},
        ].map((s, index)=>(
          <div key={s.l} style={{background:t.card,borderRadius:18,padding:"18px 16px",textAlign:"center",border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 120 + index * 50)}}>
            <div style={{fontSize:26,fontWeight:900,color:s.c,fontFamily:"'DM Sans',sans-serif"}}>{s.v}<span style={{fontSize:14,fontWeight:500,color:t.muted,marginLeft:4}}>{s.u}</span></div>
            <div style={{fontSize:12,color:t.muted,marginTop:4,fontWeight:600}}>{s.l}</div>
          </div>
        ))}
      </div>

      <div style={{marginTop:20}}>
        <h3 style={{fontSize:16,fontWeight:800,color:t.text,marginBottom:14}}>Daily Log</h3>
        {[...history].reverse().map((day,i)=>{
          const st = getStatus(day.calories, day.goal);
          const isOpen = sel===i;
          return (
            <div key={i} onClick={()=>setSel(isOpen?null:i)} style={{
              background:t.card,borderRadius:18,marginBottom:10,
              border:`1px solid ${t.border}`,cursor:"pointer",overflow:"hidden",
              transition:prefersReducedMotion ? "none" : `border-color 180ms ${MOTION_EASE_GENTLE}, transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
              animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 300, i * 36),
            }}
            onMouseEnter={e=>{e.currentTarget.style.borderColor="#7c6ff7";e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 16px 28px rgba(15,23,42,0.06)";}}
            onMouseLeave={e=>{e.currentTarget.style.borderColor=t.border;e.currentTarget.style.transform="translateY(0)";e.currentTarget.style.boxShadow="none";}}>
              <div style={{display:"flex",alignItems:"center",gap:14,padding:"16px 18px"}}>
                <div style={{width:48,height:48,borderRadius:14,background:"rgba(124,111,247,0.1)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <div style={{fontSize:13,fontWeight:800,color:"#7c6ff7"}}>{day.day}</div>
                  <div style={{fontSize:10,color:t.muted}}>{day.date.split("/").slice(0,2).join("/")}</div>
                </div>
                <div style={{flex:1}}>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:16,fontWeight:800,color:t.text}}>{day.calories.toLocaleString()} kcal</span>
                    <span style={{fontSize:11,fontWeight:700,color:st.c,background:st.bg,padding:"3px 9px",borderRadius:99}}>{st.l}</span>
                  </div>
                  <div style={{height:6,background:t.border,borderRadius:99,marginTop:8,overflow:"hidden"}}>
                    <div style={{height:"100%",background:"linear-gradient(90deg,#7c6ff7,#e86ef3)",borderRadius:99,transform:`scaleX(${Math.min((day.calories/day.goal)*100,100) / 100})`,transformOrigin:"left center",transition:prefersReducedMotion ? "none" : `transform 360ms ${MOTION_EASE_SMOOTH}`}}/>
                  </div>
                </div>
                <div style={{textAlign:"right"}}>
                  <div style={{fontSize:12,color:t.muted}}>Goal: {day.goal}</div>
                  <ChevronDown size={16} color={t.muted} style={{display:"block",marginLeft:"auto",marginTop:4,transform:isOpen?"rotate(180deg)":"rotate(0)",transition:prefersReducedMotion ? "none" : `transform 220ms ${MOTION_EASE_GENTLE}`}}/>
                </div>
              </div>
              <div style={{display:"grid",gridTemplateRows:isOpen?"1fr":"0fr",transition:prefersReducedMotion ? "none" : `grid-template-rows 280ms ${MOTION_EASE_SMOOTH}`}}>
                <div style={{overflow:"hidden"}}>
                  <div style={{borderTop:`1px solid ${t.border}`,padding:"14px 18px"}}>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10}}>
                    {[{l:"Protein",v:day.protein,c:"#6366f1"},{l:"Carbs",v:day.carbs,c:"#10b981"},{l:"Fat",v:day.fat,c:"#f59e0b"}].map((m, macroIndex)=>(
                      <div key={m.l} style={{background:t.card2,borderRadius:12,padding:"12px 8px",textAlign:"center",border:`1px solid ${t.border}`,animation:isOpen ? getMotionAnimation(prefersReducedMotion, "listItemIn", 240, macroIndex * 35) : "none"}}>
                        <div style={{fontSize:18,fontWeight:800,color:m.c}}>{m.v}g</div>
                        <div style={{fontSize:11,color:t.muted,marginTop:2}}>{m.l}</div>
                      </div>
                    ))}
                  </div>
                </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// PROFILE
// ─────────────────────────────────────────────
function ProfilePage() {
  const {user, updateUser, goal, logout, dietPlans, dark} = useApp();
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [tab, setTab] = useState("profile");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({...user, avatarId:user.avatarId || AVATAR_OPTIONS[0].id});
  const plan = dietPlans[user.goal]||dietPlans.maintain;
  const bmi = (user.weight/((user.height/100)**2)).toFixed(1);
  const bmiStatus = bmi<18.5?"Underweight":bmi<25?"Normal":bmi<30?"Overweight":"Obese";
  const bmiColor = bmi<18.5?"#38bdf8":bmi<25?"#10b981":bmi<30?"#f59e0b":"#ef4444";
  const weightData = Array.from({length:8},(_,i)=>({week:`W${i+1}`,weight:parseFloat((user.weight-Math.random()*2+1-i*0.3).toFixed(1))}));
  const selectedAvatarId = editing ? form.avatarId : user.avatarId;
  const selectedAvatar = getAvatarOption(selectedAvatarId);
  const bmrAtRest = Math.round(calculateBMR({...user,activityLevel:"sedentary",goal:"maintain"}));
  const tdee = Math.round(calculateBMR({...user,goal:"maintain"}));
  const animatedBmr = useAnimatedNumber(bmrAtRest, 620);
  const animatedTdee = useAnimatedNumber(tdee, 620);
  const animatedGoal = useAnimatedNumber(goal, 620);

  useEffect(() => {
    if (!editing) setForm({...user, avatarId:user.avatarId || AVATAR_OPTIONS[0].id});
  }, [user, editing]);

  return (
    <div style={{padding:"28px 24px 100px",maxWidth:960,margin:"0 auto",fontFamily:"'DM Sans',sans-serif",animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 440)}}>
      <TopBar title="Profile" action={
        <button onClick={async () => {
          if (!editing) {
            setEditing(true);
            return;
          }

          const savedUser = await updateUser(form);
          if (savedUser) {
            setEditing(false);
          }
        }} style={{
          padding:"9px 18px",borderRadius:12,border:"none",cursor:"pointer",
          background:editing?"#10b981":"rgba(124,111,247,0.1)",
          color:editing?"#fff":"#7c6ff7",fontSize:13,fontWeight:700,
          fontFamily:"'DM Sans',sans-serif",transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}`,
          boxShadow:editing?"0 4px 12px rgba(16,185,129,0.4)":"none",
        }}>{editing?"Save Changes":"Edit Profile"}</button>
      }/>

      {/* Hero Card */}
      <div style={{borderRadius:26,padding:"28px 28px 24px",marginTop:24,position:"relative",overflow:"hidden",
        background:"linear-gradient(135deg,#2d1b6e,#7c3aed,#a21caf)",boxShadow:"0 16px 48px rgba(124,111,247,0.3)",animation:getMotionAnimation(prefersReducedMotion, "heroRiseIn", 560)}}>
        <div style={{position:"absolute",top:-60,right:-60,width:180,height:180,borderRadius:"50%",background:"rgba(255,255,255,0.07)",animation:prefersReducedMotion ? "none" : `softPulse 6s ${MOTION_EASE_GENTLE} infinite`}}/>
        <div style={{position:"relative",display:"flex",alignItems:"center",gap:20,flexWrap:"wrap"}}>
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:8}}>
            <AvatarBadge avatarId={selectedAvatarId} size={82} borderColor="rgba(255,255,255,0.38)"/>
            <div style={{fontSize:11,fontWeight:800,color:"#fff",letterSpacing:0.5,textTransform:"uppercase"}}>{selectedAvatar.label}</div>
          </div>
          <div style={{color:"#fff",flex:1}}>
            <div style={{fontSize:24,fontWeight:900,letterSpacing:-0.5}}>{user.name}</div>
            <div style={{fontSize:13,opacity:0.7,marginTop:4}}>{user.email}</div>
            <div style={{display:"flex",gap:8,marginTop:10}}>
              {[user.goal+" weight",user.activityLevel+" activity",bmiStatus].map(tag=>(
                <span key={tag} style={{fontSize:11,fontWeight:700,background:"rgba(255,255,255,0.15)",padding:"4px 11px",borderRadius:99,textTransform:"capitalize"}}>{tag}</span>
              ))}
            </div>
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12,marginTop:22}}>
          {[{l:"Age",v:user.age},{l:"Weight",v:`${user.weight}kg`},{l:"Height",v:`${user.height}cm`},{l:"BMI",v:bmi}].map((s, index)=>(
            <div key={s.l} style={{textAlign:"center",background:"rgba(255,255,255,0.1)",borderRadius:16,padding:"12px 8px",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 110 + index * 45)}}>
              <div style={{fontSize:20,fontWeight:800,color:s.l==="BMI"?bmiColor:"#fff"}}>{s.v}</div>
              <div style={{fontSize:11,opacity:0.6,marginTop:2}}>{s.l==="BMI" ? `${s.l} · ${bmiStatus}` : s.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div style={{display:"flex",gap:4,background:t.card,borderRadius:16,padding:4,marginTop:20,border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 100)}}>
        {[{id:"profile",l:"Profile"},{id:"diet",l:"Diet Plan"},{id:"goals",l:"Goals"}].map(tb=>(
          <button key={tb.id} onClick={()=>setTab(tb.id)} style={{
            flex:1,padding:"11px",borderRadius:13,border:"none",cursor:"pointer",
            fontFamily:"'DM Sans',sans-serif",fontWeight:700,fontSize:13,
            transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
            background:tab===tb.id?"#7c6ff7":"transparent",
            color:tab===tb.id?"#fff":t.muted,
            boxShadow:tab===tb.id?"0 4px 12px rgba(124,111,247,0.35)":"none",
          }}>{tb.l}</button>
        ))}
      </div>

      {/* Profile Tab */}
      {tab==="profile" && (
        <div style={{marginTop:20,animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 360)}}>
          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 40)}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:14,marginBottom:18,flexWrap:"wrap"}}>
              <div>
                <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:"0 0 6px"}}>3D Avatar Studio</h3>
                <div style={{fontSize:12,color:t.muted}}>Pick a profile look with depth, glow, and a different personality.</div>
              </div>
              <div style={{fontSize:11,fontWeight:800,color:"#7c6ff7",background:"rgba(124,111,247,0.12)",padding:"6px 10px",borderRadius:99}}>
                {selectedAvatar.label} · {selectedAvatar.vibe}
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:12}}>
              {AVATAR_OPTIONS.map((option, optionIndex)=>{
                const active = selectedAvatarId === option.id;
                return (
                  <button key={option.id} onClick={() => editing ? setForm(p=>({...p, avatarId:option.id})) : updateUser({avatarId:option.id})} style={{
                    position:"relative",
                    padding:"16px 12px 14px",
                    borderRadius:18,
                    border:`2px solid ${active ? "#7c6ff7" : t.border}`,
                    background:active ? "linear-gradient(180deg, rgba(124,111,247,0.12), rgba(124,111,247,0.04))" : t.card2,
                    cursor:"pointer",
                    display:"flex",
                    flexDirection:"column",
                    alignItems:"center",
                    gap:10,
                    fontFamily:"'DM Sans',sans-serif",
                    transition:"transform 0.18s, box-shadow 0.18s, border-color 0.18s",
                    boxShadow:active ? "0 10px 24px rgba(124,111,247,0.18)" : "none",
                    animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 280, optionIndex * 28),
                  }}
                  onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";}}
                  onMouseLeave={e=>{e.currentTarget.style.transform="translateY(0)";}}>
                    <AvatarBadge avatarId={option.id} size={72} borderColor={active ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.22)"} />
                    <div style={{textAlign:"center"}}>
                      <div style={{fontSize:13,fontWeight:800,color:active ? "#7c6ff7" : t.text}}>{option.label}</div>
                      <div style={{fontSize:11,color:t.muted,marginTop:4}}>{option.vibe}</div>
                    </div>
                    {active && (
                      <div style={{position:"absolute",top:10,right:10,width:22,height:22,borderRadius:"50%",background:"#7c6ff7",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 6px 14px rgba(124,111,247,0.35)"}}>
                        <Check size={12} color="#fff"/>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <div style={{fontSize:11,color:t.muted,marginTop:14}}>
              {editing ? "Your avatar choice will be saved together with the rest of your profile changes." : "Tap any avatar to apply it instantly across the app."}
            </div>
          </div>

          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 90)}}>
            <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:"0 0 20px"}}>Personal Info</h3>
            {[{k:"name",l:"Full Name",type:"text"},{k:"age",l:"Age",type:"number"},{k:"weight",l:"Weight (kg)",type:"number"},{k:"height",l:"Height (cm)",type:"number"}].map(f=>(
              <div key={f.k} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 0",borderBottom:`1px solid ${t.border}`}}>
                <span style={{fontSize:13,color:t.muted,fontWeight:600,width:"40%"}}>{f.l}</span>
                {editing ? (
                  <input type={f.type} value={form[f.k]} onChange={e=>setForm(p=>({...p,[f.k]:f.type==="number"?Number(e.target.value):e.target.value}))} style={{
                    textAlign:"right",background:t.card2,border:`1px solid ${t.border}`,borderRadius:10,
                    padding:"7px 12px",color:t.text,fontSize:14,fontWeight:700,outline:"none",
                    fontFamily:"'DM Sans',sans-serif",width:"50%",
                  }}/>
                ) : (
                  <span style={{fontSize:15,fontWeight:700,color:t.text}}>{user[f.k]}</span>
                )}
              </div>
            ))}
            {editing && (
              <div style={{marginTop:20}}>
                <div style={{fontSize:13,color:t.muted,fontWeight:600,marginBottom:10}}>Activity Level</div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  {["sedentary","light","moderate","active"].map(l=>(
                    <button key={l} onClick={()=>setForm(p=>({...p,activityLevel:l}))} style={{
                      padding:"9px",borderRadius:12,border:`2px solid ${form.activityLevel===l?"#7c6ff7":t.border}`,
                      background:form.activityLevel===l?"rgba(124,111,247,0.12)":t.card2,
                      color:form.activityLevel===l?"#7c6ff7":t.muted,
                      fontSize:12,fontWeight:700,cursor:"pointer",fontFamily:"'DM Sans',sans-serif",textTransform:"capitalize",
                    }}>{l}</button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Calorie Prediction */}
          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 140)}}>
            <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:"0 0 16px"}}>
              <span style={{marginRight:8}}>🧠</span>Personalized Calorie Prediction
            </h3>
            <div style={{fontSize:12,color:t.muted,marginBottom:16}}>Based on Mifflin-St Jeor equation with your profile</div>
            {[
              {l:"Basal Metabolic Rate",v:animatedBmr,d:"Calories burned at rest"},
              {l:"Total Daily Energy (TDEE)",v:animatedTdee,d:"With your activity level"},
              {l:"Recommended Goal",v:animatedGoal,d:`For your ${user.goal} weight goal`,hl:true},
            ].map(c=>(
              <div key={c.l} style={{
                display:"flex",justifyContent:"space-between",alignItems:"center",
                padding:"14px 18px",borderRadius:16,marginBottom:10,
                background:c.hl?"rgba(124,111,247,0.08)":t.card2,
                border:`1px solid ${c.hl?"rgba(124,111,247,0.3)":t.border}`,
              }}>
                <div>
                  <div style={{fontSize:13,fontWeight:700,color:c.hl?"#7c6ff7":t.text}}>{c.l}</div>
                  <div style={{fontSize:11,color:t.muted,marginTop:3}}>{c.d}</div>
                </div>
                <div style={{fontSize:22,fontWeight:900,color:c.hl?"#7c6ff7":t.text,fontFamily:"'DM Sans',sans-serif"}}>{c.v}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Diet Tab */}
      {tab==="diet" && (
        <div style={{marginTop:20,animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 360)}}>
          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 40)}}>
            <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:"0 0 16px"}}>Your Goal</h3>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
              {[{id:"lose",l:"Lose Weight",e:"📉",d:"-500 kcal/day"},{id:"maintain",l:"Maintain",e:"⚖️",d:"TDEE calories"},{id:"gain",l:"Gain Muscle",e:"💪",d:"+300 kcal/day"}].map(g=>(
                <button key={g.id} onClick={()=>updateUser({goal:g.id})} style={{
                  padding:"18px 10px",borderRadius:18,cursor:"pointer",textAlign:"center",
                  border:`2px solid ${user.goal===g.id?"#7c6ff7":t.border}`,
                  background:user.goal===g.id?"rgba(124,111,247,0.08)":t.card2,
                  fontFamily:"'DM Sans',sans-serif",transition:"all 0.15s",
                }}>
                  <div style={{fontSize:28}}>{g.e}</div>
                  <div style={{fontSize:12,fontWeight:800,color:user.goal===g.id?"#7c6ff7":t.text,marginTop:8}}>{g.l}</div>
                  <div style={{fontSize:11,color:t.muted,marginTop:4}}>{g.d}</div>
                </button>
              ))}
            </div>
          </div>

          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 90)}}>
            <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:18}}>
              <div style={{width:40,height:40,borderRadius:12,background:t.grad,display:"flex",alignItems:"center",justifyContent:"center"}}>
                <Sparkles size={18} color="#fff"/>
              </div>
              <div>
                <div style={{fontSize:17,fontWeight:800,color:t.text}}>{plan.name}</div>
                <div style={{fontSize:12,color:t.muted}}>{plan.desc}</div>
              </div>
            </div>
            {plan.recs.map((r,i)=>(
              <div key={i} style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:10}}>
                <div style={{width:20,height:20,borderRadius:99,background:"rgba(16,185,129,0.15)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,marginTop:1}}>
                  <Check size={11} color="#10b981"/>
                </div>
                <span style={{fontSize:13,color:t.text,lineHeight:1.5}}>{r}</span>
              </div>
            ))}
          </div>

          {["breakfast","lunch","dinner","snacks"].map((mt, mealIndex)=>(
            <div key={mt} style={{background:t.card,borderRadius:18,padding:"18px 20px",border:`1px solid ${t.border}`,marginBottom:12,animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 320, 140 + mealIndex * 40)}}>
              <h4 style={{fontSize:14,fontWeight:800,color:t.text,margin:"0 0 12px",textTransform:"capitalize"}}>{mt} Ideas</h4>
              {plan.meals[mt].map((m,i)=>(
                <div key={i} style={{display:"flex",alignItems:"center",gap:10,padding:"6px 0",borderBottom:i<plan.meals[mt].length-1?`1px solid ${t.border}`:"none"}}>
                  <div style={{width:6,height:6,borderRadius:99,background:"#7c6ff7",flexShrink:0}}/>
                  <span style={{fontSize:13,color:t.muted}}>{m}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Goals Tab */}
      {tab==="goals" && (
        <div style={{marginTop:20,animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 360)}}>
          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 40)}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
              <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:0}}>Weight Trend</h3>
              <span style={{fontSize:12,color:"#10b981",fontWeight:700}}>↓ 2.1kg this month</span>
            </div>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={weightData}>
                <defs>
                  <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c6ff7" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#7c6ff7" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={dark?"#1e1e30":"#f0f0ff"} vertical={false}/>
                <XAxis dataKey="week" tick={{fontSize:11,fill:t.muted,fontFamily:"'DM Sans',sans-serif"}} axisLine={false} tickLine={false}/>
                <YAxis domain={["auto","auto"]} tick={{fontSize:11,fill:t.muted,fontFamily:"'DM Sans',sans-serif"}} axisLine={false} tickLine={false}/>
                <Tooltip formatter={v=>[`${parseFloat(v).toFixed(1)} kg`]} contentStyle={{background:t.card,border:`1px solid ${t.border}`,borderRadius:12,color:t.text,fontFamily:"'DM Sans',sans-serif"}}/>
                <Area type="monotone" dataKey="weight" stroke="#7c6ff7" strokeWidth={2.5} fill="url(#wg)" dot={{fill:"#7c6ff7",r:4,strokeWidth:0}} isAnimationActive={!prefersReducedMotion} animationDuration={720}/>
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div style={{background:t.card,borderRadius:22,padding:24,border:`1px solid ${t.border}`,marginBottom:16,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 90)}}>
            <h3 style={{fontSize:16,fontWeight:800,color:t.text,margin:"0 0 18px"}}>Achievements</h3>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              {[
                {e:"🔥",n:"7-Day Streak",d:"Logged 7 days in a row",earned:true},
                {e:"💧",n:"Hydration Hero",d:"Hit water goal 5 days",earned:true},
                {e:"🎯",n:"Goal Crusher",d:"Hit calorie goal 10 days",earned:false},
                {e:"📸",n:"AI Scanner",d:"Used AI food scanner",earned:false},
              ].map((a, achievementIndex)=>(
                <div key={a.n} style={{
                  padding:"18px 16px",borderRadius:18,
                  border:`1px solid ${a.earned?"rgba(245,158,11,0.3)":t.border}`,
                  background:a.earned?"rgba(245,158,11,0.05)":t.card2,
                  opacity:a.earned?1:0.5,
                  animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 300, achievementIndex * 36),
                }}>
                  <div style={{fontSize:28}}>{a.e}</div>
                  <div style={{fontSize:13,fontWeight:800,color:a.earned?"#f59e0b":t.text,marginTop:10}}>{a.n}</div>
                  <div style={{fontSize:11,color:t.muted,marginTop:4}}>{a.d}</div>
                </div>
              ))}
            </div>
          </div>

          <button onClick={logout} style={{
            width:"100%",padding:"15px",borderRadius:18,
            border:`2px solid rgba(239,68,68,0.3)`,background:"rgba(239,68,68,0.05)",
            color:"#ef4444",fontSize:14,fontWeight:800,cursor:"pointer",
            fontFamily:"'DM Sans',sans-serif",display:"flex",alignItems:"center",justifyContent:"center",gap:10,
            transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}, border-color 180ms ${MOTION_EASE_GENTLE}`,
          }}
          onMouseEnter={e=>{e.currentTarget.style.background="rgba(239,68,68,0.1)";e.currentTarget.style.borderColor="rgba(239,68,68,0.6)";e.currentTarget.style.transform="translateY(-1px)";}}
          onMouseLeave={e=>{e.currentTarget.style.background="rgba(239,68,68,0.05)";e.currentTarget.style.borderColor="rgba(239,68,68,0.3)";e.currentTarget.style.transform="translateY(0)";}}>
            <LogOut size={18}/>Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// EXERCISE DATA
// ─────────────────────────────────────────────
const EXERCISE_DB = {
  cardio: [
    { name:"Running (Moderate)", emoji:"🏃", cal:450, duration:30, level:"Beginner", equipment:"None", muscles:"Full Body", desc:"Steady-pace run to burn fat and boost cardiovascular health.", steps:["Warm up with 5-min brisk walk","Run at comfortable pace for 20–30 min","Cool down with 5-min slow walk","Stretch hamstrings, calves, quads"] },
    { name:"Jump Rope", emoji:"🪢", cal:400, duration:20, level:"Beginner", equipment:"Jump Rope", muscles:"Full Body", desc:"High-intensity cardio that burns calories fast and improves coordination.", steps:["Start with 30s on / 30s rest intervals","Progress to 1 min on / 20s rest","Keep elbows close to body","Land softly on balls of feet"] },
    { name:"Cycling (Outdoor)", emoji:"🚴", cal:500, duration:45, level:"Beginner", equipment:"Bicycle", muscles:"Legs, Core", desc:"Low-impact cardio great for fat loss and leg strength.", steps:["Adjust seat to hip height","Start with flat terrain","Maintain 70-90 RPM cadence","Gradually add hills as fitness improves"] },
    { name:"HIIT Circuit", emoji:"⚡", cal:600, duration:25, level:"Intermediate", equipment:"None", muscles:"Full Body", desc:"Alternating high-intensity bursts with short rest for maximum calorie burn.", steps:["30s Burpees → 15s rest","30s High Knees → 15s rest","30s Mountain Climbers → 15s rest","30s Jump Squats → 15s rest","Repeat 4 rounds"] },
    { name:"Swimming", emoji:"🏊", cal:550, duration:40, level:"Intermediate", equipment:"Pool", muscles:"Full Body", desc:"Full-body low-impact workout ideal for joints and cardio.", steps:["Warm up with 2 laps easy freestyle","Alternate freestyle and breaststroke","Include 4×25m sprint sets","Cool down with backstroke laps"] },
    { name:"Stair Climbing", emoji:"🪜", cal:380, duration:30, level:"Beginner", equipment:"None", muscles:"Glutes, Legs", desc:"Simple but effective cardio using stairs or a stepper machine.", steps:["Start with 10 min continuous climbing","Add 2-step skips for glute activation","Rest 1 min between sets","Aim for 3 sets of 10 minutes"] },
    { name:"Rowing Machine", emoji:"🚣", cal:520, duration:30, level:"Intermediate", equipment:"Rowing Machine", muscles:"Back, Arms, Core", desc:"Full-body cardio that also builds strength and posture.", steps:["Set resistance to moderate level","Drive with legs first, then lean back","Pull handle to lower chest","Return slowly — legs, body, arms"] },
    { name:"Zumba / Dance Cardio", emoji:"💃", cal:420, duration:45, level:"Beginner", equipment:"None", muscles:"Full Body", desc:"Fun, music-driven cardio that burns calories without feeling like exercise.", steps:["Follow instructor cues for warm-up","Mix high and low intensity songs","Focus on hip movement and footwork","Cool down with slow dance stretches"] },
  ],
  strength: [
    { name:"Push-ups", emoji:"💪", cal:150, duration:15, level:"Beginner", equipment:"None", muscles:"Chest, Triceps, Shoulders", desc:"Classic upper body exercise for chest, shoulders, and triceps.", steps:["Place hands shoulder-width apart","Keep body in straight plank line","Lower chest to 2cm above floor","Push back up fully — 3 sets × 15 reps"] },
    { name:"Squats (Bodyweight)", emoji:"🏋️", cal:180, duration:15, level:"Beginner", equipment:"None", muscles:"Quads, Glutes, Hamstrings", desc:"Compound lower body move that builds leg and glute strength.", steps:["Stand feet shoulder-width apart","Push hips back as you lower down","Thighs parallel to floor at bottom","Drive through heels to stand — 4×12"] },
    { name:"Deadlift (Barbell)", emoji:"🏋️", cal:300, duration:30, level:"Advanced", equipment:"Barbell", muscles:"Back, Hamstrings, Glutes", desc:"King of compound lifts for posterior chain strength.", steps:["Bar over mid-foot, hip-width stance","Hinge at hips, grip outside knees","Drive floor away — keep bar close to shins","Lock hips at top — 4 sets × 5 reps"] },
    { name:"Dumbbell Bench Press", emoji:"🛋️", cal:220, duration:25, level:"Intermediate", equipment:"Dumbbells", muscles:"Chest, Triceps", desc:"Builds chest mass and shoulder stability using dumbbells.", steps:["Lie on bench, dumbbells at chest level","Press up until arms nearly locked","Lower slowly for 3-second count","3 sets × 10–12 reps"] },
    { name:"Pull-ups / Chin-ups", emoji:"🔝", cal:200, duration:20, level:"Intermediate", equipment:"Pull-up Bar", muscles:"Back, Biceps", desc:"Best bodyweight exercise for back width and bicep strength.", steps:["Hang with overhand grip, arms straight","Pull chest to bar, elbows to ribs","Lower fully between each rep","Use band assistance if needed — 3×8"] },
    { name:"Lunges", emoji:"🚶", cal:160, duration:15, level:"Beginner", equipment:"None", muscles:"Quads, Glutes", desc:"Unilateral leg exercise for balance, strength, and glute definition.", steps:["Step forward into a long stride","Lower back knee toward the floor","Keep front knee over ankle","Alternate legs — 3 sets × 12 each leg"] },
    { name:"Overhead Press", emoji:"🙌", cal:200, duration:20, level:"Intermediate", equipment:"Dumbbells / Barbell", muscles:"Shoulders, Triceps", desc:"Builds shoulder mass and upper body pressing power.", steps:["Hold barbell at collar-bone height","Press overhead until arms locked","Lower to start under control","4 sets × 8 reps"] },
    { name:"Plank", emoji:"🧱", cal:80, duration:10, level:"Beginner", equipment:"None", muscles:"Core, Shoulders", desc:"Isometric hold that builds deep core stability and endurance.", steps:["Forearms on floor, elbows under shoulders","Keep body in dead-straight line","Squeeze glutes and brace core","Hold 30–60 sec × 4 sets"] },
    { name:"Romanian Deadlift (RDL)", emoji:"🏋️", cal:250, duration:25, level:"Intermediate", equipment:"Dumbbells / Barbell", muscles:"Hamstrings, Glutes, Lower Back", desc:"Hip-hinge movement targeting hamstrings and glute-ham tie-in.", steps:["Hold bar at thigh level, soft knee bend","Push hips back, lower bar along legs","Feel stretch in hamstrings at bottom","Drive hips forward to stand — 3×10"] },
    { name:"Bicep Curls", emoji:"💪", cal:120, duration:15, level:"Beginner", equipment:"Dumbbells", muscles:"Biceps, Forearms", desc:"Classic isolation exercise for bicep peak and arm size.", steps:["Hold dumbbells at sides, palms forward","Curl to shoulder height, squeeze at top","Lower slowly for 3-second negative","3 sets × 12 reps each arm"] },
  ],
  flexibility: [
    { name:"Sun Salutation (Yoga)", emoji:"🧘", cal:100, duration:20, level:"Beginner", equipment:"Yoga Mat", muscles:"Full Body", desc:"A flowing yoga sequence that stretches and strengthens the entire body.", steps:["Mountain Pose → Upward Salute","Forward Fold → Half Lift","Plank → Chaturanga → Upward Dog","Downward Dog → step forward → Upward Salute → Mountain","Repeat 8 rounds slowly"] },
    { name:"Full Body Stretch Routine", emoji:"🤸", cal:60, duration:15, level:"Beginner", equipment:"None", muscles:"Full Body", desc:"Morning or post-workout stretches to improve flexibility and reduce soreness.", steps:["Neck rolls — 5 each direction","Chest opener — clasp hands behind back","Hip flexor lunge stretch — 45s each","Seated hamstring stretch — 45s each","Figure-4 glute stretch — 45s each side"] },
    { name:"Yoga Flow (Vinyasa)", emoji:"🧘", cal:200, duration:40, level:"Intermediate", equipment:"Yoga Mat", muscles:"Full Body", desc:"Dynamic yoga linking breath with movement for flexibility and mindfulness.", steps:["Child's Pose warm-up — 2 min","Flow through 4 Sun Salutations","Warrior I → II → III sequence","Seated hip openers: Pigeon Pose","Savasana (rest) — 5 min"] },
    { name:"Pilates Core Routine", emoji:"⭕", cal:180, duration:30, level:"Intermediate", equipment:"Mat", muscles:"Core, Hips, Back", desc:"Controlled movements to build deep core strength and postural alignment.", steps:["The Hundred — 100 breath pumps","Roll-Up — 10 reps","Single-Leg Stretch — 10 each","Double-Leg Stretch — 10 reps","Crisscross — 10 each side"] },
    { name:"Foam Rolling", emoji:"🪵", cal:50, duration:10, level:"Beginner", equipment:"Foam Roller", muscles:"Full Body", desc:"Self-myofascial release to ease soreness, improve mobility, and recover faster.", steps:["Roll calves — 60s each","IT band — 60s each side","Upper back — 90s","Lats — 60s each side","Hold on tight spots for 20–30s"] },
    { name:"Hip Flexibility Routine", emoji:"🦵", cal:70, duration:15, level:"Beginner", equipment:"None", muscles:"Hips, Groin, Glutes", desc:"Targeted hip openers for desk workers, runners, and anyone with tight hips.", steps:["Butterfly stretch — 60s","Pigeon pose — 60s each side","Kneeling hip flexor lunge — 45s each","Deep squat hold (Malasana) — 60s","90/90 hip stretch — 60s each"] },
  ],
};

const GOALS_CONFIG = {
  "Lose Weight":    { color:"#ef4444", emoji:"🔥", cats:["cardio","flexibility"],   focus:"High cardio, caloric burn focus" },
  "Build Muscle":   { color:"#7c6ff7", emoji:"💪", cats:["strength","cardio"],       focus:"Heavy compound lifts + recovery" },
  "Stay Fit":       { color:"#10b981", emoji:"⚡", cats:["cardio","strength","flexibility"], focus:"Balanced mix of all categories" },
  "Improve Cardio": { color:"#f59e0b", emoji:"🚴", cats:["cardio"],                  focus:"Zone 2 + HIIT cardio progression" },
  "Flexibility":    { color:"#06b6d4", emoji:"🧘", cats:["flexibility","cardio"],    focus:"Daily mobility & stretch practice" },
};

const WEEKLY_PLANS = {
  "Lose Weight":    ["Cardio 30min","Strength Upper","Rest / Walk","Cardio HIIT","Strength Lower","Cardio 45min","Active Rest"],
  "Build Muscle":   ["Push Day","Pull Day","Legs","Rest","Push Day","Pull Day","Rest"],
  "Stay Fit":       ["Full Body Strength","Cardio 30min","Yoga / Flex","Strength","Cardio HIIT","Active Recovery","Rest"],
  "Improve Cardio": ["Easy Run 30min","HIIT 25min","Rest","Cycling 45min","Run Intervals","Long Run 50min","Rest"],
  "Flexibility":    ["Yoga Flow","Light Cardio","Pilates","Rest","Full Body Stretch","Yoga + Foam Roll","Rest"],
};

// ─────────────────────────────────────────────
// EXERCISE PAGE
// ─────────────────────────────────────────────
function ExerciseCard({ ex, t, delay=0 }) {
  const [open, setOpen] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const catColor = ex.level==="Beginner"?"#10b981":ex.level==="Intermediate"?"#f59e0b":"#ef4444";

  return (
    <div style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:16,overflow:"hidden",transition:prefersReducedMotion ? "none" : `box-shadow 200ms ${MOTION_EASE_GENTLE}, transform 200ms ${MOTION_EASE_GENTLE}`,boxShadow:open?"0 8px 32px rgba(0,0,0,.15)":"none",animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 320, delay)}}>
      <button onClick={()=>setOpen(v=>!v)} style={{width:"100%",background:"none",border:"none",cursor:"pointer",padding:"16px 18px",display:"flex",alignItems:"center",gap:14,textAlign:"left"}}>
        <div style={{fontSize:32,lineHeight:1}}>{ex.emoji}</div>
        <div style={{flex:1}}>
          <div style={{fontWeight:700,fontSize:15,color:t.text,marginBottom:4}}>{ex.name}</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            <span style={{fontSize:11,fontWeight:600,background:"rgba(239,68,68,.15)",color:"#ef4444",padding:"2px 8px",borderRadius:20}}>🔥 {ex.cal} kcal</span>
            <span style={{fontSize:11,fontWeight:600,background:"rgba(99,102,241,.12)",color:"#7c6ff7",padding:"2px 8px",borderRadius:20}}>⏱ {ex.duration} min</span>
            <span style={{fontSize:11,fontWeight:600,background:`${catColor}22`,color:catColor,padding:"2px 8px",borderRadius:20}}>{ex.level}</span>
          </div>
        </div>
        <div style={{color:t.muted,transition:prefersReducedMotion ? "none" : `transform 220ms ${MOTION_EASE_GENTLE}`,transform:open?"rotate(180deg)":"none"}}>
          <ChevronDown size={18}/>
        </div>
      </button>
      <div style={{display:"grid",gridTemplateRows:open?"1fr":"0fr",transition:prefersReducedMotion ? "none" : `grid-template-rows 280ms ${MOTION_EASE_SMOOTH}`}}>
        <div style={{overflow:"hidden"}}>
          <div style={{borderTop:`1px solid ${t.border}`,padding:"16px 18px",background:t.bg}}>
          <div style={{fontSize:13,color:t.muted,marginBottom:12}}>{ex.desc}</div>
          <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>
            <span style={{fontSize:12,color:t.muted}}>🏋️ <b style={{color:t.text}}>{ex.equipment}</b></span>
            <span style={{fontSize:12,color:t.muted}}>💪 <b style={{color:t.text}}>{ex.muscles}</b></span>
          </div>
          <div style={{fontWeight:700,fontSize:13,color:t.text,marginBottom:8}}>How to do it:</div>
          {ex.steps.map((s,i)=>(
            <div key={i} style={{display:"flex",gap:10,marginBottom:6,alignItems:"flex-start",animation:open ? getMotionAnimation(prefersReducedMotion, "listItemIn", 240, i * 35) : "none"}}>
              <div style={{minWidth:22,height:22,borderRadius:"50%",background:"linear-gradient(135deg,#7c6ff7,#a78bfa)",color:"#fff",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>{i+1}</div>
              <div style={{fontSize:13,color:t.muted,lineHeight:1.5}}>{s}</div>
            </div>
          ))}
        </div>
        </div>
      </div>
    </div>
  );
}

function ExercisePage() {
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const { user, totCal, goal: calGoal } = useApp();
  const [selGoal, setSelGoal] = useState("Stay Fit");
  const [selLevel, setSelLevel] = useState("All");
  const [selCat, setSelCat] = useState("All");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPlan, setAiPlan] = useState(null);
  const [burnedToday, setBurnedToday] = useState(0);
  const [loggedExs, setLoggedExs] = useState([]);

  const gc = GOALS_CONFIG[selGoal];

  const allExercises = [
    ...EXERCISE_DB.cardio.map(e=>({...e,cat:"cardio"})),
    ...EXERCISE_DB.strength.map(e=>({...e,cat:"strength"})),
    ...EXERCISE_DB.flexibility.map(e=>({...e,cat:"flexibility"})),
  ];

  const filtered = allExercises.filter(e => {
    const goalOk = selCat==="All" ? gc.cats.includes(e.cat) : e.cat===selCat;
    const levelOk = selLevel==="All" || e.level===selLevel;
    return goalOk && levelOk;
  });

  const weekPlan = WEEKLY_PLANS[selGoal];
  const days = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const todayIdx = new Date().getDay()===0?6:new Date().getDay()-1;

  const netCal = totCal - burnedToday;
  const animatedConsumed = useAnimatedNumber(totCal, 620);
  const animatedBurned = useAnimatedNumber(burnedToday, 620);
  const animatedNetCal = useAnimatedNumber(netCal, 620);

  function buildOfflineWorkoutPlan() {
    const levelMatched = allExercises.filter(ex =>
      gc.cats.includes(ex.cat) && (selLevel === "All" ? ex.level !== "Advanced" : ex.level === selLevel)
    );
    const pool = (levelMatched.length ? levelMatched : allExercises.filter(ex => gc.cats.includes(ex.cat))).slice(0, 4);
    const firstName = user.name?.split(" ")[0] || "there";

    const todayPlan = pool.map(ex => {
      const prescription = ex.cat === "strength"
        ? {
            sets: selGoal === "Build Muscle" ? "4 sets" : "3 sets",
            reps: selGoal === "Build Muscle" ? "8-10 reps" : "10-12 reps",
            rest: "75 sec",
          }
        : ex.cat === "cardio"
          ? {
              sets: "1 block",
              reps: `${ex.duration} min`,
              rest: "60 sec walk",
            }
          : {
              sets: "3 rounds",
              reps: `${Math.min(ex.duration, 15)} min`,
              rest: "30 sec",
            };

      return {
        exercise: ex.name,
        ...prescription,
        calories: Math.round(ex.cal * (ex.cat === "strength" ? 0.65 : 0.75)),
        tip: ex.steps?.[0] || ex.desc,
      };
    });

    return {
      greeting: `Here is your ${selGoal.toLowerCase()} gym plan, ${firstName}.`,
      todayPlan,
      totalCalBurn: todayPlan.reduce((sum, ex) => sum + ex.calories, 0),
      recoveryTip:
        selGoal === "Build Muscle"
          ? "Take 25-35g protein after training and sleep at least 7 hours."
          : selGoal === "Lose Weight"
            ? "Pair this workout with a high-protein meal and plenty of water."
            : "Cool down for 5-10 minutes and keep your hydration steady.",
      weekHighlight: `Today's focus: ${weekPlan[todayIdx]}${burnedToday > 0 ? ` - ${burnedToday} kcal already logged` : ""}`,
    };
  }

  async function getAIPlan() {
    setAiLoading(true);
    setAiPlan(null);
    const offlinePlan = buildOfflineWorkoutPlan();
    try {
      const text = await aiCall([{
        role: "user",
        content: `You are a certified fitness coach. Create a personalized workout plan.
User profile:
- Goal: ${selGoal}
- Fitness level: ${selLevel === "All" ? "Intermediate" : selLevel}
- Age: ${user.age || 25}, Weight: ${user.weight || 70}kg, Gender: ${user.gender || "Male"}
- Calories consumed today: ${totCal} kcal, Calorie goal: ${calGoal} kcal

Return ONLY valid JSON with no markdown fences, no extra text, no comments:
{"greeting":"motivational message","todayPlan":[{"exercise":"name","sets":"3 sets","reps":"12 reps","rest":"60s","calories":200,"tip":"quick tip"}],"totalCalBurn":450,"recoveryTip":"tip","weekHighlight":"focus"}`
      }], 1200);
      const clean = text.replace(/```json\n?|```\n?/g, "").trim();
      const parsed = JSON.parse(clean);
      setAiPlan(parsed);
    } catch(e) {
      console.error("AI workout error:", e);
      setAiPlan(offlinePlan);
      toast("AI plan unavailable - switched to built-in gym planner.", "info");
    } finally {
      setAiLoading(false);
    }
  }

  function logExercise(ex) {
    setBurnedToday(p=>p+ex.cal);
    setLoggedExs(p=>[...p, {...ex, loggedAt: new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}]);
    toast(`✅ Logged ${ex.name} — ${ex.cal} kcal burned!`, "success");
  }

  return (
    <div style={{padding:"24px 20px",maxWidth:900,margin:"0 auto",animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 440)}}>
      {/* Header */}
      <TopBar title="Exercise" subtitle="Workouts tailored to your goals" icon={<Dumbbell size={22} color="#7c6ff7"/>}/>

      {/* Calorie Balance Card */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:12,marginBottom:24}}>
        {[
          {label:"Consumed",val:totCal,unit:"kcal",color:"#ef4444",emoji:"🍽️"},
          {label:"Burned",val:burnedToday,unit:"kcal",color:"#10b981",emoji:"🔥"},
          {label:"Net Balance",val:netCal,unit:"kcal",color: netCal>calGoal?"#ef4444":"#7c6ff7",emoji:"⚖️"},
        ].map((s, index)=>(
          <div key={s.label} style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:16,padding:"14px 16px",textAlign:"center",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 360, 70 + index * 45)}}>
            <div style={{fontSize:22}}>{s.emoji}</div>
            <div style={{fontWeight:800,fontSize:20,color:s.color,margin:"4px 0"}}>{(s.label === "Consumed" ? animatedConsumed : s.label === "Burned" ? animatedBurned : animatedNetCal).toLocaleString()}</div>
            <div style={{fontSize:11,color:t.muted,fontWeight:600}}>{s.label} ({s.unit})</div>
          </div>
        ))}
      </div>

      {/* Goal Selector */}
      <div style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:20,padding:"20px",marginBottom:20,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 400, 130)}}>
        <div style={{fontWeight:700,fontSize:15,color:t.text,marginBottom:14}}>🎯 Your Fitness Goal</div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
          {Object.entries(GOALS_CONFIG).map(([g,cfg], index)=>(
            <button key={g} onClick={()=>setSelGoal(g)} style={{
              padding:"8px 16px",borderRadius:24,border:`2px solid ${selGoal===g?cfg.color:t.border}`,
              background:selGoal===g?`${cfg.color}22`:"transparent",
              color:selGoal===g?cfg.color:t.muted,fontWeight:700,fontSize:13,cursor:"pointer",transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, border-color 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 300, 150 + index * 28)
            }}>{cfg.emoji} {g}</button>
          ))}
        </div>
        <div style={{marginTop:12,fontSize:13,color:t.muted,padding:"10px 14px",background:`${gc.color}11`,borderRadius:14,border:`1px solid ${gc.color}33`,boxShadow:`inset 0 1px 0 ${gc.color}12`}}>
          💡 {gc.focus}
        </div>
      </div>

      {/* Weekly Plan */}
      <div style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:20,padding:"20px",marginBottom:20,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 400, 190)}}>
        <div style={{fontWeight:700,fontSize:15,color:t.text,marginBottom:14}}>📅 Weekly Plan — {selGoal}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:6}}>
          {days.map((d,i)=>(
            <div key={d} style={{
              borderRadius:12,padding:"10px 4px",textAlign:"center",
              background: i===todayIdx ? `linear-gradient(135deg,${gc.color},${gc.color}bb)` : `${t.border}44`,
              border:`1.5px solid ${i===todayIdx?gc.color:t.border}`,
              boxShadow: i===todayIdx?"0 4px 14px rgba(0,0,0,.15)":"none",
              animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 280, i * 34),
            }}>
              <div style={{fontSize:11,fontWeight:700,color:i===todayIdx?"#fff":t.muted,marginBottom:4}}>{d}</div>
              <div style={{fontSize:10,color:i===todayIdx?"rgba(255,255,255,.9)":t.muted,lineHeight:1.3}}>{weekPlan[i]}</div>
            </div>
          ))}
        </div>
      </div>

      {/* AI Plan Generator */}
      <div style={{background:`linear-gradient(135deg,${gc.color}22,#7c6ff722)`,border:`1px solid ${gc.color}44`,borderRadius:20,padding:"20px",marginBottom:20,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 250)}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:aiPlan?14:0,flexWrap:"wrap",gap:10}}>
          <div>
            <div style={{fontWeight:700,fontSize:15,color:t.text}}>🤖 AI Workout Coach</div>
            <div style={{fontSize:12,color:t.muted,marginTop:2}}>Get a personalized plan based on your profile & today's meals</div>
          </div>
          <button onClick={getAIPlan} disabled={aiLoading} style={{
            padding:"10px 22px",borderRadius:24,border:"none",cursor:aiLoading?"not-allowed":"pointer",
            background:`linear-gradient(135deg,${gc.color},#7c6ff7)`,color:"#fff",fontWeight:700,fontSize:13,
            display:"flex",alignItems:"center",gap:8,opacity:aiLoading?.7:1,
            transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
            boxShadow:"0 10px 22px rgba(124,111,247,0.16)"
          }}>
            {aiLoading?<><Loader2 size={15} style={{animation:"spin 1s linear infinite"}}/> Generating...</>:<><Sparkles size={15}/> Get My Plan</>}
          </button>
        </div>
        {aiPlan && (
          <div style={{marginTop:4}}>
            <div style={{fontStyle:"italic",color:gc.color,fontWeight:600,fontSize:14,marginBottom:14,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 260)}}>"{aiPlan.greeting}"</div>
            <div style={{display:"grid",gap:10,marginBottom:14}}>
              {aiPlan.todayPlan?.map((ex,i)=>(
                <div key={i} style={{background:t.card,borderRadius:14,padding:"14px 16px",border:`1px solid ${t.border}`,display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:8,animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 280, i * 40)}}>
                  <div>
                    <div style={{fontWeight:700,color:t.text,fontSize:14}}>{ex.exercise}</div>
                    <div style={{fontSize:12,color:t.muted,marginTop:3}}>{ex.sets} · {ex.reps} · Rest: {ex.rest}</div>
                    <div style={{fontSize:12,color:"#10b981",marginTop:3}}>💡 {ex.tip}</div>
                  </div>
                  <span style={{background:"rgba(239,68,68,.12)",color:"#ef4444",fontWeight:700,fontSize:13,padding:"4px 12px",borderRadius:20,whiteSpace:"nowrap"}}>🔥 {ex.calories} kcal</span>
                </div>
              ))}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <div style={{background:t.card,borderRadius:12,padding:"12px 14px",border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 280, 70)}}>
                <div style={{fontSize:11,color:t.muted,fontWeight:600,marginBottom:4}}>TOTAL BURN ESTIMATE</div>
                <div style={{fontWeight:800,fontSize:22,color:"#ef4444"}}>🔥 {aiPlan.totalCalBurn} kcal</div>
              </div>
              <div style={{background:t.card,borderRadius:12,padding:"12px 14px",border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 280, 110)}}>
                <div style={{fontSize:11,color:t.muted,fontWeight:600,marginBottom:4}}>THIS WEEK</div>
                <div style={{fontSize:13,color:t.text,fontWeight:600}}>{aiPlan.weekHighlight}</div>
              </div>
            </div>
            {aiPlan.recoveryTip && (
              <div style={{marginTop:10,padding:"10px 14px",background:"rgba(16,185,129,.1)",borderRadius:12,fontSize:13,color:"#10b981",fontWeight:600}}>
                🥗 Recovery Tip: {aiPlan.recoveryTip}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter + Exercise List */}
      <div style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:20,padding:"20px",marginBottom:20,animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 310)}}>
        <div style={{fontWeight:700,fontSize:15,color:t.text,marginBottom:14}}>🏋️ Exercise Library</div>
        {/* Filters */}
        <div style={{display:"flex",gap:8,marginBottom:16,flexWrap:"wrap"}}>
          <div style={{display:"flex",gap:6}}>
            {["All","cardio","strength","flexibility"].map(c=>(
              <button key={c} onClick={()=>setSelCat(c)} style={{
                padding:"6px 14px",borderRadius:20,border:`1.5px solid ${selCat===c?"#7c6ff7":t.border}`,
                background:selCat===c?"#7c6ff722":"transparent",color:selCat===c?"#7c6ff7":t.muted,
                fontWeight:600,fontSize:12,cursor:"pointer",textTransform:"capitalize",transition:prefersReducedMotion ? "none" : `transform 160ms ${MOTION_EASE_GENTLE}, border-color 160ms ${MOTION_EASE_GENTLE}, color 160ms ${MOTION_EASE_GENTLE}`
              }}>{c==="cardio"?"🏃 Cardio":c==="strength"?"💪 Strength":c==="flexibility"?"🧘 Flexibility":"All"}</button>
            ))}
          </div>
          <div style={{display:"flex",gap:6}}>
            {["All","Beginner","Intermediate","Advanced"].map(l=>(
              <button key={l} onClick={()=>setSelLevel(l)} style={{
                padding:"6px 14px",borderRadius:20,border:`1.5px solid ${selLevel===l?gc.color:t.border}`,
                background:selLevel===l?`${gc.color}22`:"transparent",color:selLevel===l?gc.color:t.muted,
                fontWeight:600,fontSize:12,cursor:"pointer",transition:prefersReducedMotion ? "none" : `transform 160ms ${MOTION_EASE_GENTLE}, border-color 160ms ${MOTION_EASE_GENTLE}, color 160ms ${MOTION_EASE_GENTLE}`
              }}>{l}</button>
            ))}
          </div>
        </div>
        <div style={{fontSize:12,color:t.muted,marginBottom:12}}>{filtered.length} exercises for your goal • Click to expand</div>
        <div style={{display:"grid",gap:10}}>
          {filtered.map((ex,i)=>(
            <div key={i} style={{position:"relative"}}>
              <ExerciseCard ex={ex} t={t} delay={i * 36}/>
              <button onClick={()=>logExercise(ex)} style={{
                position:"absolute",top:14,right:44,background:"linear-gradient(135deg,#10b981,#059669)",
                border:"none",borderRadius:20,color:"#fff",fontSize:11,fontWeight:700,padding:"4px 12px",
                cursor:"pointer",zIndex:2,transition:prefersReducedMotion ? "none" : `transform 160ms ${MOTION_EASE_GENTLE}, box-shadow 160ms ${MOTION_EASE_GENTLE}`,boxShadow:"0 8px 18px rgba(16,185,129,0.18)"
              }}>+ Log</button>
            </div>
          ))}
        </div>
      </div>

      {/* Today's Log */}
      {loggedExs.length>0 && (
        <div style={{background:t.card,border:`1px solid ${t.border}`,borderRadius:20,padding:"20px",animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 360)}}>
          <div style={{fontWeight:700,fontSize:15,color:t.text,marginBottom:14}}>✅ Today's Workout Log</div>
          <div style={{display:"grid",gap:8}}>
            {loggedExs.map((e,i)=>(
              <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 14px",background:t.bg,borderRadius:12,border:`1px solid ${t.border}`,animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 260, i * 36)}}>
                <div style={{display:"flex",gap:10,alignItems:"center"}}>
                  <span style={{fontSize:22}}>{e.emoji}</span>
                  <div>
                    <div style={{fontWeight:600,fontSize:14,color:t.text}}>{e.name}</div>
                    <div style={{fontSize:11,color:t.muted}}>{e.loggedAt} · {e.duration} min</div>
                  </div>
                </div>
                <span style={{fontWeight:700,color:"#10b981",fontSize:14}}>−{e.cal} kcal</span>
              </div>
            ))}
          </div>
          <div style={{marginTop:12,padding:"12px 16px",background:"linear-gradient(135deg,rgba(16,185,129,.15),rgba(5,150,105,.1))",borderRadius:12,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontWeight:600,color:t.text}}>Total Burned Today</span>
            <span style={{fontWeight:800,fontSize:20,color:"#10b981"}}>🔥 {animatedBurned} kcal</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// VOICE INPUT COMPONENT (used in MealTracker)
// ─────────────────────────────────────────────
function VoiceInput({ onResult }) {
  const t = useTheme();
  const prefersReducedMotion = usePrefersReducedMotion();
  const { user, addFood } = useApp();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState(null);
  const recRef = useRef(null);

  const supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  function startListening() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recRef.current = rec;
    rec.onresult = e => {
      const txt = e.results[0][0].transcript;
      setTranscript(txt);
      parseVoice(txt);
    };
    rec.onerror = () => { setListening(false); toast("Mic error. Allow microphone access.","error"); };
    rec.onend = () => setListening(false);
    rec.start();
    setListening(true);
    setTranscript("");
    setParsed(null);
  }

  function stopListening() {
    recRef.current?.stop();
    setListening(false);
  }

  async function parseVoice(txt) {
    setParsing(true);
    try {
      const text = await aiCall([{ role: "user", content:
        `Parse this voice food log into JSON. User said: "${txt}"
Return ONLY a JSON array of food items (no markdown):
[{"name":"Roti","qty":2,"unit":"piece","cal":180,"pro":5,"carb":36,"fat":2,"meal":"dinner"}]
Rules:
- Estimate calories & macros realistically for Indian/common foods
- qty is the count/amount mentioned
- meal: guess breakfast/lunch/dinner/snacks from context (default "dinner")
- If multiple foods, include all` }], 600);
      const clean = text.replace(/```[a-z]*\n?|```\n?/g, "").trim();
      setParsed(JSON.parse(clean));
    } catch(e) {
      const message = String(e?.message || "");
      if (/401|403/.test(message)) {
        toast("Your session expired. Sign in again to use voice parsing.", "error");
      } else if (/503/.test(message)) {
        toast("Voice parsing is not configured on the server yet.", "error");
      } else {
        toast("Couldn't parse that. Try again.", "error");
      }
    }
    setParsing(false);
  }

  function confirmLog() {
    if (!parsed) return;
    parsed.forEach(item => {
      addFood(item.meal || "dinner", {
        id: Date.now() + Math.random(),
        name: item.name,
        cal: item.cal || 0,
        pro: item.pro || 0,
        carb: item.carb || 0,
        fat: item.fat || 0,
        srv: item.qty || 1,
        unit: item.unit || "piece",
        emoji: "🎤",
        cat: "Voice",
      }, item.qty || 1);
    });
    toast(`✅ Logged ${parsed.length} item(s) from voice!`, "success");
    setParsed(null);
    setTranscript("");
    if (onResult) onResult();
  }

  if (!supported) return null;

  return (
    <div style={{ background: t.card, borderRadius: 20, padding: "18px 20px", border: `1px solid ${t.border}`, marginBottom: 20, animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 80) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: transcript ? 14 : 0 }}>
        <div style={{ width: 42, height: 42, borderRadius: 13, background: listening ? "linear-gradient(135deg,#ef4444,#f97316)" : "linear-gradient(135deg,#7c6ff7,#a78bfa)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, animation: listening && !prefersReducedMotion ? "pulse 1s infinite" : "none", boxShadow:listening ? "0 12px 24px rgba(239,68,68,0.24)" : "0 12px 24px rgba(124,111,247,0.18)" }}>
          {listening ? <MicOff size={18} color="#fff" /> : <Mic size={18} color="#fff" />}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: t.text }}>🎤 Voice Food Logging</div>
          <div style={{ fontSize: 12, color: t.muted, marginTop: 2 }}>Say: "I ate 2 rotis and paneer sabzi"</div>
        </div>
        <button onClick={listening ? stopListening : startListening} style={{
          padding: "9px 18px", borderRadius: 24, border: "none", cursor: "pointer",
          background: listening ? "rgba(239,68,68,0.12)" : "linear-gradient(135deg,#7c6ff7,#a78bfa)",
          color: listening ? "#ef4444" : "#fff", fontWeight: 700, fontSize: 13, fontFamily: "'DM Sans',sans-serif",
          display: "flex", alignItems: "center", gap: 7,
          transition: prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}`,
          boxShadow: listening ? "none" : "0 10px 20px rgba(124,111,247,0.2)",
        }}>
          {listening ? <><MicOff size={14} /> Stop</> : <><Mic size={14} /> Speak</>}
        </button>
      </div>

      {listening && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "rgba(239,68,68,0.08)", borderRadius: 12, marginTop: 12, animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 240) }}>
          <div style={{ display: "flex", gap: 3 }}>
            {[0,1,2,3,4].map(i => (
              <div key={i} style={{ width: 3, borderRadius: 99, background: "#ef4444", animation: prefersReducedMotion ? "none" : `wave 0.8s ${i * 0.1}s infinite alternate`, height: 12 + i * 4, opacity:prefersReducedMotion ? 0.45 + i * 0.1 : 1 }} />
            ))}
          </div>
          <span style={{ fontSize: 13, color: "#ef4444", fontWeight: 600 }}>Listening… speak now</span>
        </div>
      )}

      {transcript && !listening && (
        <div style={{ marginTop: 12, animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 260) }}>
          <div style={{ fontSize: 12, color: t.muted, marginBottom: 6, fontWeight: 600 }}>HEARD:</div>
          <div style={{ padding: "10px 14px", background: t.card2, borderRadius: 12, fontSize: 14, color: t.text, fontStyle: "italic", border: `1px solid ${t.border}` }}>
            "{transcript}"
          </div>
        </div>
      )}

      {parsing && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, color: "#7c6ff7", fontSize: 13, fontWeight: 600, animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 240) }}>
          <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> AI is parsing your food…
        </div>
      )}

      {parsed && (
        <div style={{ marginTop: 14, animation:getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 280) }}>
          <div style={{ fontSize: 12, color: t.muted, fontWeight: 600, marginBottom: 8 }}>PARSED — CONFIRM TO LOG:</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {parsed.map((item, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: "rgba(16,185,129,0.08)", borderRadius: 12, border: "1px solid rgba(16,185,129,0.2)", animation:getMotionAnimation(prefersReducedMotion, "listItemIn", 260, i * 40) }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: t.text }}>{item.name} × {item.qty} {item.unit}</div>
                  <div style={{ fontSize: 11, color: t.muted, marginTop: 2 }}>P:{item.pro}g · C:{item.carb}g · F:{item.fat}g · {item.meal}</div>
                </div>
                <span style={{ fontWeight: 800, color: "#10b981", fontSize: 15 }}>🔥 {item.cal} kcal</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={() => { setParsed(null); setTranscript(""); }} style={{ flex: 1, padding: "10px", borderRadius: 12, border: `1.5px solid ${t.border}`, background: "transparent", color: t.muted, fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "'DM Sans',sans-serif", transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, border-color 180ms ${MOTION_EASE_GENTLE}` }}>Discard</button>
            <button onClick={confirmLog} style={{ flex: 2, padding: "10px", borderRadius: 12, border: "none", background: "linear-gradient(135deg,#10b981,#059669)", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "'DM Sans',sans-serif", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition:prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`, boxShadow:"0 10px 22px rgba(16,185,129,0.2)" }}>
              <Check size={15} /> Log {parsed.length} Item{parsed.length > 1 ? "s" : ""}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// AI CALORIE COACH
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// ML MODEL INFERENCE (loads nutri_model.json)
// ─────────────────────────────────────────────
let _model = null;

async function loadModel() {
  if (_model) return _model;
  try {
    const res = await fetch("/nutri_model.json");
    if (!res.ok) throw new Error("Model not found");
    _model = await res.json();
    return _model;
  } catch { return null; }
}

function tokenize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim().split(/\s+/).filter(Boolean);
}

function getNgrams(tokens, n) {
  const out = [];
  for (let i = 0; i <= tokens.length - n; i++) out.push(tokens.slice(i, i + n).join(" "));
  return out;
}

function tfidfVector(text, model) {
  const vocab = model.tfidf.vocab;
  const idf   = model.tfidf.idf;
  const dim   = idf.length;
  const vec   = new Float32Array(dim);
  const tokens = tokenize(text);
  const terms = [
    ...getNgrams(tokens, 1),
    ...getNgrams(tokens, 2),
    ...getNgrams(tokens, 3),
  ];
  const tf = {};
  terms.forEach(t => { tf[t] = (tf[t] || 0) + 1; });
  Object.entries(tf).forEach(([term, count]) => {
    if (vocab[term] !== undefined) {
      const idx = vocab[term];
      const tfVal = model.tfidf.sublinear_tf ? (1 + Math.log(count)) : count;
      vec[idx] = tfVal * idf[idx];
    }
  });
  // L2 normalize
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dim; i++) vec[i] /= norm;
  return vec;
}

function softmax(logits) {
  const max = Math.max(...logits);
  const exps = logits.map(l => Math.exp(l - max));
  const sum  = exps.reduce((a, b) => a + b, 0);
  return exps.map(e => e / sum);
}

function predictIntent(text, model) {
  const vec    = tfidfVector(text, model);
  const coef   = model.classifier.coef;
  const intercept = model.classifier.intercept;
  const classes   = model.classifier.classes;
  const logits = coef.map((row, i) => {
    let dot = intercept[i];
    for (let j = 0; j < row.length; j++) dot += row[j] * vec[j];
    return dot;
  });
  const probs = softmax(logits);
  const topIdx = probs.reduce((best, p, i) => p > probs[best] ? i : best, 0);
  return { intent: classes[topIdx], confidence: probs[topIdx] };
}

// ── RESPONSE TEMPLATES ──
function formatNextMealForCoach(nextMealRecommendation) {
  if (!nextMealRecommendation?.options?.length) {
    return "Log a little more food first and I'll suggest your best next meal.";
  }

  return `🍽️ **What To Eat Next**\n\n${nextMealRecommendation.reason}\n\n**Best ${nextMealRecommendation.mealLabel.toLowerCase()} options right now:**\n\n${nextMealRecommendation.options.map((option, index) => `${index + 1}. **${option.label}** — ${option.totals.cal} kcal | P:${option.totals.pro}g C:${option.totals.carb}g F:${option.totals.fat}g\n${option.items.map((item) => `   ${item.emoji || "🍽️"} ${item.name} (${item.qty}${item.unit})`).join("\n")}`).join("\n\n")}\n\n💡 Open the dashboard and tap **Add This ${nextMealRecommendation.mealLabel}** if you want to log one instantly.`;
}

function formatDamageControlForCoach(damageControlPlan, cheatMealCheckIn) {
  if (!cheatMealCheckIn || cheatMealCheckIn.status === "unknown") {
    return "First tell me this: did you actually have a cheat meal today, what type was it, what exactly did you eat, and what time did you have it? You can also use the dashboard cheat-meal check-in and I'll build the reset plan from that.";
  }

  if (cheatMealCheckIn.status === "no") {
    return "Nice, no cheat meal is logged. Then you don't need damage control right now — just stay on your normal meal plan.";
  }

  if (!String(cheatMealCheckIn.mealName || "").trim() || !cheatMealCheckIn.time) {
    return "I need two more things before I build the reset plan: what exactly you ate, and what time you had it.";
  }

  if (!damageControlPlan) {
    return "I have your cheat-meal check-in, but I still need a bit more food data to build the reset plan clearly.";
  }

  const resetMealBlock = damageControlPlan.resetMeal
    ? `\n**Best reset dinner:** **${damageControlPlan.resetMeal.label}** — ${damageControlPlan.resetMeal.totals.cal} kcal | P:${damageControlPlan.resetMeal.totals.pro}g\n${damageControlPlan.resetMeal.items.map((item) => `   ${item.emoji || "🍽️"} ${item.name} (${item.qty}${item.unit})`).join("\n")}`
    : "";

  return `🔥 **${damageControlPlan.title}**\n\n${damageControlPlan.message}\n\n**Why:** ${damageControlPlan.triggerSummary}\n\n**Tonight:**\n${damageControlPlan.tonightSteps.map((step) => `• ${step}`).join("\n")}${resetMealBlock}\n\n**Tomorrow:**\n${damageControlPlan.tomorrowSteps.map((step) => `• ${step}`).join("\n")}\n\n💡 Open the dashboard to use the quick actions like **Add Reset Dinner** or **Open Workout Plan**.`;
}

function buildCoachResponse(input, ctx) {
  const q = input.toLowerCase().trim();
  const { user, totCal, calGoal, totMacros, meals, foods, detectedIntent, nextMealRecommendation, damageControlPlan, cheatMealCheckIn } = ctx;
  const remaining   = calGoal - totCal;
  const name        = user.name?.split(" ")[0] || "friend";
  const goal        = user.goal || "maintain";
  const weight      = user.weight || 70;
  const protein_needed = Math.round(weight * (goal === "gain" ? 2.2 : 1.8));
  const protein_left   = Math.max(0, protein_needed - totMacros.pro);
  const water       = Math.round(weight * 0.033 * 1000);
  const allItems    = Object.values(meals).flat();
  const isOverEaten = totCal > calGoal * 1.1;
  const isUnderEaten= totCal < calGoal * 0.6;
  const highProtein = foods.filter(f => f.pro >= 15).slice(0,5).map(f=>`${f.emoji} **${f.name}** — ${f.pro}g protein`).join("\n");
  const lowCal      = foods.filter(f => f.cal < 50).slice(0,5).map(f=>`${f.emoji} **${f.name}** — ${f.cal} kcal`).join("\n");
  const vegFoods    = foods.filter(f=>["Vegetables","Legumes","Fruit"].includes(f.cat)).slice(0,6).map(f=>`${f.emoji} **${f.name}**`).join(", ");
  const pick = arr  => arr[Math.floor(Math.random() * arr.length)];

  const intent = detectedIntent || "unknown";
  const wantsNextMeal = /\b(next meal|eat next|eat now|next snack|what can i eat now|what should i eat next)\b/.test(q);
  const wantsDamageControl = /\b(ate too much|overeat|over ate|cheat meal|damage control|undo this|what should i do now|too much today)\b/.test(q);

  if (wantsNextMeal) {
    return formatNextMealForCoach(nextMealRecommendation);
  }

  if (wantsDamageControl) {
    return formatDamageControlForCoach(damageControlPlan, cheatMealCheckIn);
  }

  const responses = {
    greeting: pick([
      `Hey ${name}! 👋 I'm your **Smart Nutrition Coach** — no internet needed!\n\nToday: **${totCal}/${calGoal} kcal** consumed.\n\nAsk me:\n• "What should I eat for dinner?"\n• "Give me a meal plan"\n• "Am I hitting my protein goal?"`,
      `Hello ${name}! 😊 Today's snapshot:\n🔥 **${totCal}/${calGoal}** kcal\n💪 Protein: **${totMacros.pro}g** / ${protein_needed}g\n\nHow can I help? Ask me anything! 🎯`
    ]),

    status: () => {
      const pct = Math.round((totCal/calGoal)*100);
      const s = isOverEaten ? "⚠️ Over goal" : isUnderEaten ? "📉 Under-eating" : "✅ On track";
      return `📊 **Today's Report — ${name}:**\n\n🔥 Calories: **${totCal}/${calGoal}** (${pct}%) — ${s}\n💪 Protein: **${totMacros.pro}g** / ${protein_needed}g needed\n🍞 Carbs: **${totMacros.carb}g** | 🧈 Fat: **${totMacros.fat}g**\n\n${isOverEaten?`You're **${totCal-calGoal} kcal over**. Have a light dinner — soup, salad, or cucumber! 🥗`:isUnderEaten?`Too little eaten! **${remaining} kcal remaining** — have a proper meal now! 🍽️`:`Great! **${remaining} kcal left** for today. ${goal==="lose"?"Stay in deficit! 💪":goal==="gain"?"Have a high-protein snack! 🥚":"Keep it balanced! ⚖️"}`}`;
    },

    dinner: () => {
      const lim = remaining > 0 ? Math.min(remaining, 600) : 400;
      return `🌙 **Dinner Ideas** (under **${lim} kcal**):\n\n${remaining <= 0
        ? `⚠️ You've already hit your goal (${totCal}/${calGoal} kcal)!\n\n• 🥗 Vegetable soup + cucumber salad\n• 🍵 Green tea + 1 small fruit\n• 🥒 Cucumber + curd (raita)`
        : `**${remaining} kcal remaining** — perfect for dinner!\n\n• 🍛 Dal + 2 roti + sabzi (~450 kcal)\n• 🥗 Grilled ${goal==="gain"?"chicken":"paneer"} + salad (~500 kcal)\n• 🍚 Khichdi + curd (~380 kcal)\n• 🥦 Stir-fry veggies + brown rice (~350 kcal)\n\n**Avoid:** Fried foods, heavy desserts after 8 PM 🕗`}`;
    },

    breakfast: () => {
      const ideas = goal==="lose"
        ? ["2 eggs + green tea + 1 fruit — 250 kcal 🥚","Moong dal chilla + curd — 300 kcal 🟢","Oatmeal (40g) + banana — 320 kcal 🫙","Besan chilla + chutney — 280 kcal 🫓"]
        : goal==="gain"
        ? ["Oatmeal + 3 eggs + banana + milk — 650 kcal 💪","Aloo paratha (2) + curd + butter — 600 kcal 🫓","Bread (4) + peanut butter + banana — 700 kcal 🥜"]
        : ["Idli (3) + sambar + chutney — 300 kcal 🥟","Poha + sprouts + green tea — 320 kcal 🍚","2 eggs + 2 toast + OJ — 380 kcal 🥚"];
      return `☀️ **Breakfast Ideas — ${goal} goal:**\n\n${ideas.map((i,n)=>`${n+1}. ${i}`).join("\n")}\n\n💡 Eat within **1 hour of waking up** for best metabolism! ⏰`;
    },

    lunch: () => `🌤 **Lunch Ideas — ${goal} goal:**\n\n${goal==="lose"
      ?"1. Dal + 2 roti + sabzi + salad — 500 kcal 🍛\n2. Brown rice + rajma + cucumber — 480 kcal 🫘\n3. Quinoa bowl + grilled veggies — 420 kcal 🌾"
      :goal==="gain"
      ?"1. Rice + chicken curry + dal — 800 kcal 🍗\n2. Rajma rice + paneer + raita — 750 kcal 🫘\n3. Roti (3) + mutton curry — 850 kcal 🥩"
      :"1. Dal + roti + sabzi + curd — 580 kcal 🍛\n2. Rice + sambhar + salad — 520 kcal 🍚\n3. Paneer bhurji + 2 roti — 600 kcal 🧀"}\n\n⏰ Best time: **12:30–2:00 PM**. Don't skip lunch!`,

    snacks: `🍎 **Healthy Snack Ideas:**\n\n**Under 150 kcal:**\n• 🥒 Cucumber + lemon + chaat masala\n• 🍊 1 orange or guava\n• ☕ Green tea + 5 almonds\n• 🥛 Chaas — only 40 kcal!\n\n**Under 250 kcal:**\n• 🌰 Mixed nuts (30g)\n• 🌱 Moong sprouts chaat\n• 🫙 Greek yogurt + honey\n• 🍌 Banana + 1 tsp peanut butter\n\n${goal==="gain"?"💪 **Pre-bed:** Paneer + nuts for muscle recovery!\n":""}⚠️ **Avoid after 9 PM:** Chips, biscuits, sweets!`,

    protein: `💪 **Protein Status — ${name}:**\n\nConsumed: **${totMacros.pro}g** | Target: **${protein_needed}g/day**\n${protein_left>0?`Still need: **${protein_left}g more** today! ⚠️`:"✅ Protein goal met!"}\n\n**Best protein sources:**\n${highProtein}\n\n💡 Tip: Spread protein across **4 meals** for better absorption!`,

    water: `💧 **Water for ${name}:**\n\nBased on your weight (**${weight}kg**):\n🎯 **${water}ml/day** (${Math.round(water/250)} glasses)\n\n**Tips:**\n• 1 glass first thing in morning 🌅\n• Drink 30 min before each meal\n• Carry a 1L bottle — refill twice\n• Add lemon for electrolytes 🍋`,

    overeating: formatDamageControlForCoach(damageControlPlan, cheatMealCheckIn),

    tomorrow: () => {
      const b = goal==="lose"?"Eggs (2) + green tea + 1 fruit":goal==="gain"?"Oatmeal + banana + 3 eggs + milk":"Poha/Idli + curd + fruit";
      const l = goal==="lose"?"Dal + salad + 1 roti + sabzi":goal==="gain"?"Rice + dal + paneer + salad":"Dal + roti + sabzi + curd";
      const d = goal==="lose"?"Vegetable soup + 1 roti + curd":goal==="gain"?"Chicken/paneer + rice + dal":"Dal + 2 roti + sabzi";
      return `📅 **Tomorrow's Meal Plan** (${calGoal} kcal — ${goal}):\n\n☀️ **Breakfast:** ${b}\n🌤 **Lunch:** ${l}\n🍎 **Snack:** Fruit + almonds (~150 kcal)\n🌙 **Dinner:** ${d}\n\n💧 Water: **${water}ml** all day!`;
    },

    weight_loss: `🔥 **Weight Loss Tips for ${name}:**\n\nYour target: **${calGoal} kcal/day** (${totCal} consumed today)\n\n**Top 5 Rules:**\n1. **500 kcal deficit** daily → lose ~0.5kg/week\n2. Eat **${protein_needed}g protein** to preserve muscle\n3. Walk **8,000–10,000 steps** daily 🚶\n4. Avoid: white rice, maida, sugar, fried, cold drinks ❌\n5. Sleep **7–8 hours** — poor sleep = weight gain!\n\n**Best fat-loss foods:**\n${lowCal}`,

    muscle_gain: `💪 **Muscle Building — ${name}:**\n\nCalorie target: **${calGoal} kcal/day** (eat ALL of it!)\nProtein target: **${protein_needed}g/day**\n\n**Must-eat foods:**\n${highProtein}\n\n**Daily structure:**\n• Breakfast: High-carb + protein 🍳\n• Post-workout: Protein within **30 min** 🥚\n• Every meal: Include protein source 💪\n• Before bed: Paneer/curd (casein) 🧀\n\nCurrent protein: ${totMacros.pro}g / ${protein_needed}g → ${protein_left>0?`**Need ${protein_left}g more!**`:"✅ Met!"}`,

    calories_left: remaining>0
      ?`📊 **${name}, you have ${remaining} kcal remaining!**\n\nEaten: **${totCal}/${calGoal} kcal**\n\n**What fits in ${remaining} kcal:**\n${remaining>=500?"• Full meal: dal + roti + sabzi":remaining>=250?"• Light meal: 1 roti + dal OR fruits + nuts":"• Very light: 1 fruit + chaas"}\n\n${goal==="lose"?"💡 Try to end 200 kcal under goal for fat loss!":"💡 Eat up! Don't leave too many calories unused!"}`
      :`⚠️ **Calorie goal reached!**\n\nEaten: **${totCal} kcal** / ${calGoal} kcal\nOver by: **${Math.abs(remaining)} kcal**\n\n${Math.abs(remaining)<100?"✅ Small overage — totally fine!":"Avoid eating more. Drink water or green tea if hungry. 💧"}`,

    macros: () => {
      const cP=totMacros.pro*4, cC=totMacros.carb*4, cF=totMacros.fat*9, tot=totCal||1;
      return `📊 **Macro Breakdown:**\n\n🔵 Protein: **${totMacros.pro}g** = ${cP} kcal (${Math.round(cP/tot*100)}%)\n🟢 Carbs: **${totMacros.carb}g** = ${cC} kcal (${Math.round(cC/tot*100)}%)\n🟡 Fat: **${totMacros.fat}g** = ${cF} kcal (${Math.round(cF/tot*100)}%)\n\n**Ideal for ${goal}:**\n${goal==="lose"?"Protein 40% | Carbs 30% | Fat 30% 🔥":goal==="gain"?"Protein 30% | Carbs 50% | Fat 20% 💪":"Protein 30% | Carbs 45% | Fat 25% ⚖️"}\n\n${protein_left>0?`⚠️ Protein low — need ${protein_left}g more`:"✅ Protein: Good!"}`;
    },

    today_log: allItems.length===0
      ?`No food logged today ${name}! 😮\n\nGo to **Meals** tab to log food.\nOr use 🎤 **Voice Log** — say "I ate 2 rotis and dal"!`
      :`🍽️ **Today's Food Log:**\n\n${Object.entries(meals).map(([t,items])=>items.length?`**${t.charAt(0).toUpperCase()+t.slice(1)}:** ${items.map(i=>`${i.name}(${i.cal}kcal)`).join(", ")}`:null).filter(Boolean).join("\n")}\n\n📊 Total: **${totCal} kcal** | P:${totMacros.pro}g C:${totMacros.carb}g F:${totMacros.fat}g\n${remaining>0?`\n💡 **${remaining} kcal remaining!**`:`\n✅ Calorie goal reached!`}`,

    meal_plan: () => {
      const t1=goal==="gain"?650:goal==="lose"?320:380;
      const t3=goal==="gain"?780:goal==="lose"?540:580;
      const t5=goal==="gain"?620:goal==="lose"?400:480;
      return `📋 **Full Day Plan — ${goal.toUpperCase()} (${calGoal} kcal):**\n\n☀️ **Breakfast** (~${t1} kcal): ${goal==="gain"?"Oatmeal + 3 eggs + banana + milk":goal==="lose"?"2 eggs + green tea + fruit":"Poha/Idli + curd + fruit"}\n🕙 **Snack** (~150 kcal): Almonds + fruit\n🌤 **Lunch** (~${t3} kcal): ${goal==="gain"?"Rice + chicken/paneer + dal + salad":goal==="lose"?"Dal + 2 roti + sabzi + salad":"Dal + roti + sabzi + curd"}\n🕓 **Snack** (~${goal==="gain"?180:100} kcal): ${goal==="gain"?"PB toast + milk":"Chaas + cucumber"}\n🌙 **Dinner** (~${t5} kcal): ${goal==="gain"?"Roti (3) + paneer/egg curry":goal==="lose"?"Soup + 1 roti + salad":"Dal + 2 roti + sabzi"}\n\n💧 Water: **${water}ml** all day!`;
    },

    bmi: () => {
      const h=(user.height||170)/100, bmi=(weight/(h*h)).toFixed(1);
      const s=bmi<18.5?"Underweight 📉":bmi<25?"Normal ✅":bmi<30?"Overweight ⚠️":"Obese 🔴";
      return `📊 **BMI for ${name}:**\n\nHeight: **${user.height||170}cm** | Weight: **${weight}kg**\nBMI: **${bmi}** — ${s}\n\nIdeal weight for your height: **${Math.round(21*h*h)}–${Math.round(24*h*h)}kg**\n\n${goal==="lose"?`Need to lose: **${Math.max(0,weight-Math.round(23*h*h))}kg**`:goal==="gain"?`Target: **${Math.round(24*h*h)}–${Math.round(26*h*h)}kg**`:"Maintain with **"+calGoal+" kcal/day** 🎯"}`;
    },

    vegetarian: `🥦 **Vegetarian Protein Sources:**\n\n${vegFoods}\n\n**Top picks:**\n• 🧀 Paneer — 18g protein/100g\n• 🫘 Rajma + rice — complete protein!\n• 🌱 Moong sprouts — easy, high protein\n• 🫙 Greek yogurt — 10g/100g\n• 🌾 Quinoa — all 9 amino acids!\n\n💡 **Combo tip:** Dal + Rice = complete amino acid profile! 🍚+🫘`,

    exercise: () => {
      const burn=goal==="lose"?450:goal==="gain"?300:400;
      return `🏋️ **Exercise Plan for ${name} — ${goal} goal:**\n\n${goal==="lose"
        ?"• 20 min HIIT / running 🏃\n• 15 min strength (squats, push-ups)\n• 10 min walk after dinner 🚶\n• ~450 kcal burned 🔥"
        :goal==="gain"
        ?"• Heavy compound lifts (squat, deadlift, bench) 🏋️\n• 4 sets × 8-10 reps\n• Keep cardio light (10 min walk)\n• ~300 kcal burned 🔥"
        :"• 30 min brisk walk/jog 🏃\n• 20 min full-body strength\n• 10 min stretch 🧘\n• ~400 kcal burned 🔥"}\n\n💡 Go to **Exercise** tab for full workout library!`;
    },

    thanks: pick([
      `You're welcome ${name}! 😊 Stay consistent — results will follow! 💪`,
      `Happy to help ${name}! 🙌 Remember:\n✅ Consistency beats perfection\n✅ Track every meal\n✅ Stay hydrated 💧\n\nYou've got this! 🔥`
    ]),

    maintain: `⚖️ **Weight Maintenance for ${name}:**\n\nYour maintenance target: **${calGoal} kcal/day**\nToday: **${totCal} kcal** consumed\n\n**Key rules:**\n• Stay within ±100 kcal of your goal daily\n• Weigh yourself weekly (same time, same day)\n• Keep protein at **${protein_needed}g/day** to preserve muscle\n• Mix cardio + strength training 3–4x/week\n• Don't skip meals — keeps metabolism stable 🔥\n\n**Tip:** If weight creeps up, cut 200 kcal for 1 week. If dropping, add 200 kcal. Simple!`,

    cheat_meal: formatDamageControlForCoach(damageControlPlan, cheatMealCheckIn),
  };

  // Resolve functions
  const resp = responses[intent];
  const text = typeof resp === "function" ? resp() : (resp || null);
  if (text) return text;

  // Fallback
  return pick([
    `🤔 Let me help ${name}! Here's your today's summary:\n\n🔥 **${totCal}/${calGoal} kcal** | 💪 Protein: **${totMacros.pro}g**/${protein_needed}g\n${remaining>0?`📊 **${remaining} kcal remaining**`:"✅ Goal reached!"}\n\nTry asking:\n• "What should I eat for dinner?"\n• "Give me tomorrow's meal plan"\n• "How much protein do I need?"`,
    `I'm your **offline nutrition coach** — I work without internet! 🚀\n\nI can help with: 🍽️ Meals · 💧 Water · 💪 Protein · 🔥 Calories · 📊 Macros · 🏋️ Exercise\n\nWhat would you like to know?`
  ]);
}

const QUICK_PROMPTS = [
  "What should I eat next?",
  "What should I eat for dinner?",
  "I ate too much today — what should I do?",
  "Give me a high-protein breakfast idea",
  "How much water should I drink?",
  "Give me tomorrow's full meal plan",
  "Am I on track with my calories?",
  "What snacks can I have?",
  "How much protein do I need today?",
];

function CoachPage() {
  const t = useTheme();
  const isDesktop = useDesktopLayout();
  const prefersReducedMotion = usePrefersReducedMotion();
  const { user, totCal, goal: calGoal, totMacros, meals, foods, nextMealRecommendation, damageControlPlan, cheatMealCheckIn } = useApp();
  const [modelStatus, setModelStatus] = useState("loading");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: `Hey ${user.name?.split(" ")[0] || "there"}! 👋 I'm your **Smart Nutrition Coach**!\n\nToday: **${totCal} kcal** of **${calGoal} kcal** goal consumed.\n\nLoading ML model… 🧠`,
      ts: new Date()
    }
  ]);

  // Load ML model on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    let active = true;

    loadModel().then(m => {
      if (!active) return;
      if (m) {
        setModelStatus("ready");
        setMessages([{ role:"assistant", text:`Hey ${user.name?.split(" ")[0]||"there"}! 👋 ML model loaded (${(m.accuracy*100).toFixed(0)}% accuracy) 🧠✅\n\nToday: **${totCal}/${calGoal} kcal** consumed.\n\nAsk me anything about nutrition, meals, or your fitness goal!`, ts: new Date() }]);
      } else {
        setModelStatus("fallback");
        setMessages([{ role:"assistant", text:`Hey ${user.name?.split(" ")[0]||"there"}! 👋 I'm your **Smart Nutrition Coach**!\n\n_(ML model not found — using built-in engine. Add \`nutri_model.json\` to \`public/\` for upgraded ML!)_\n\nToday: **${totCal}/${calGoal} kcal** consumed. Ask me anything! 🎯`, ts: new Date() }]);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [loading, messages, prefersReducedMotion]);

  function sendMessage(quickText) {
    const txt = (quickText || input).trim();
    if (!txt) return;
    setInput("");
    setMessages(p => [...p, { role: "user", text: txt, ts: new Date() }]);
    setLoading(true);
    setTimeout(async () => {
      const model = _model;
      let detectedIntent = null;
      if (model) {
        const result = predictIntent(txt, model);
        detectedIntent = result.confidence > 0.35 ? result.intent : null;
      }
      const reply = buildCoachResponse(txt, { user, totCal, calGoal, totMacros, meals, foods, detectedIntent, nextMealRecommendation, damageControlPlan, cheatMealCheckIn });
      setMessages(p => [...p, { role: "assistant", text: reply, ts: new Date() }]);
      setLoading(false);
    }, 500 + Math.random() * 300);
  }

  function handleKey(e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  const Bubble = ({ msg, index }) => {
    const isBot = msg.role === "assistant";
    const entryAnimation = prefersReducedMotion
      ? "none"
      : `${isBot ? "chatInLeft" : "chatInRight"} 420ms ${MOTION_EASE_SMOOTH} both`;
    // Render **bold** markdown
    const renderText = (text) =>
      text.split("\n").map((line, i, arr) => (
        <span key={i}>
          {line.split(/(\*\*[^*]+\*\*)/).map((part, j) =>
            part.startsWith("**") && part.endsWith("**")
              ? <strong key={j}>{part.slice(2, -2)}</strong>
              : part
          )}
          {i < arr.length - 1 && <br />}
        </span>
      ));

    return (
      <div style={{
        display: "flex",
        justifyContent: isBot ? "flex-start" : "flex-end",
        marginBottom: 14,
        gap: 10,
        alignItems: "flex-end",
        animation: entryAnimation,
        animationDelay: prefersReducedMotion ? "0ms" : `${Math.min(index * 42, 180)}ms`,
      }}>
        {isBot && (
          <div style={{
            width: 34,
            height: 34,
            borderRadius: 11,
            background: "linear-gradient(135deg,#7c6ff7,#a78bfa)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            boxShadow: "0 10px 24px rgba(124,111,247,0.18)",
          }}>
            <Bot size={16} color="#fff" />
          </div>
        )}
        <div style={{
          maxWidth: "78%", padding: "12px 16px",
          borderRadius: isBot ? "4px 18px 18px 18px" : "18px 4px 18px 18px",
          background: isBot ? t.card : "linear-gradient(135deg,#7c6ff7,#a78bfa)",
          color: isBot ? t.text : "#fff",
          border: isBot ? `1px solid ${t.border}` : "none",
          fontSize: 14, lineHeight: 1.7, fontWeight: 500,
          boxShadow: isBot ? "0 14px 28px rgba(15,23,42,0.06)" : "0 12px 28px rgba(124,111,247,0.28)",
          transition: prefersReducedMotion ? "none" : `transform 220ms ${MOTION_EASE_GENTLE}, box-shadow 220ms ${MOTION_EASE_GENTLE}`,
        }}>
          {renderText(msg.text)}
          <div style={{ fontSize: 10, marginTop: 6, opacity: 0.45 }}>
            {msg.ts.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
        {!isBot && (
          <AvatarBadge avatarId={user.avatarId} size={34} borderColor="rgba(255,255,255,0.28)" />
        )}
      </div>
    );
  };

  return (
    <div style={{
      display: "flex",
      flexDirection: "column",
      minHeight: "100vh",
      height: isDesktop ? "100vh" : `calc(100dvh - ${MOBILE_NAV_HEIGHT}px)`,
      fontFamily: "'DM Sans',sans-serif",
      background: t.bg,
    }}>
      {/* Header */}
      <div style={{
        padding: "18px 20px 14px",
        borderBottom: `1px solid ${t.border}`,
        background: t.card,
        flexShrink: 0,
        animation: getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 440),
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{
            width: 46,
            height: 46,
            borderRadius: 14,
            background: "linear-gradient(135deg,#7c6ff7,#a78bfa)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 14px 28px rgba(124,111,247,0.22)",
          }}>
            <Bot size={22} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: t.text }}>Smart Nutrition Coach</div>
            <div style={{
              fontSize: 12,
              color: modelStatus === "ready" ? "#10b981" : modelStatus === "fallback" ? "#f59e0b" : "#7c6ff7",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 5,
            }}>
              <div style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: modelStatus === "ready" ? "#10b981" : modelStatus === "fallback" ? "#f59e0b" : "#7c6ff7",
                animation: prefersReducedMotion ? "none" : "softPulse 1.8s ease-in-out infinite",
              }} />
              {modelStatus === "ready"
                ? "ML ready · Fast answers · Offline"
                : modelStatus === "fallback"
                  ? "Offline engine · No API needed · Always ready"
                  : "Warming up coach · Loading nutrition model"}
            </div>
          </div>
          <div style={{ marginLeft: "auto", textAlign: "right" }}>
            <div style={{ fontSize: 11, color: t.muted }}>Today</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: totCal > calGoal ? "#ef4444" : "#7c6ff7" }}>{totCal}/{calGoal} kcal</div>
          </div>
        </div>
      </div>

      {/* Chat area */}
      <div style={{
        flex: 1,
        overflowY: "auto",
        padding: "20px 16px 10px",
        display: "flex",
        flexDirection: "column",
      }}>
        {messages.map((m, i) => <Bubble key={i} msg={m} index={i} />)}
        {loading && (
          <div style={{
            display: "flex",
            gap: 10,
            alignItems: "flex-end",
            marginBottom: 14,
            animation: getMotionAnimation(prefersReducedMotion, "chatInLeft", 260),
          }}>
            <div style={{
              width: 34,
              height: 34,
              borderRadius: 11,
              background: "linear-gradient(135deg,#7c6ff7,#a78bfa)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 10px 24px rgba(124,111,247,0.18)",
            }}>
              <Bot size={16} color="#fff" />
            </div>
            <div style={{
              padding: "13px 18px",
              borderRadius: "4px 18px 18px 18px",
              background: t.card,
              border: `1px solid ${t.border}`,
              boxShadow: "0 14px 28px rgba(15,23,42,0.06)",
            }}>
              <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                {[0, 1, 2].map(i => (
                  <div key={i} style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "#7c6ff7",
                    animation: prefersReducedMotion ? "none" : `typingPulse 1s ${i * 0.14}s infinite`,
                    opacity: prefersReducedMotion ? 0.45 + i * 0.15 : 1,
                  }} />
                ))}
                <span style={{ fontSize: 11, color: t.muted, fontWeight: 700, marginLeft: 6, letterSpacing: 0.2 }}>
                  Coach is thinking
                </span>
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts */}
      {messages.length <= 2 && (
        <div style={{
          padding: "0 16px 10px",
          flexShrink: 0,
          animation: getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 80),
        }}>
          <div style={{ fontSize: 11, color: t.muted, fontWeight: 700, marginBottom: 8, letterSpacing: 0.5 }}>QUICK QUESTIONS</div>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4, WebkitOverflowScrolling: "touch" }}>
            {QUICK_PROMPTS.map(p => (
              <button key={p} onClick={() => sendMessage(p)} style={{
                flexShrink: 0, padding: "8px 14px", borderRadius: 20,
                border: `1.5px solid ${t.border}`, background: t.card,
                color: t.muted, fontSize: 12, fontWeight: 600, cursor: "pointer",
                fontFamily: "'DM Sans',sans-serif", whiteSpace: "nowrap",
                transition: prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, border-color 180ms ${MOTION_EASE_GENTLE}, color 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}`,
              }}
                onMouseEnter={e => {
                  e.currentTarget.style.borderColor = "#7c6ff7";
                  e.currentTarget.style.color = "#7c6ff7";
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow = "0 10px 20px rgba(124,111,247,0.14)";
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.borderColor = t.border;
                  e.currentTarget.style.color = t.muted;
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                }}>
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div style={{
        padding: "10px 16px 20px",
        borderTop: `1px solid ${t.border}`,
        background: t.card,
        flexShrink: 0,
        animation: getMotionAnimation(prefersReducedMotion, "surfaceRiseIn", 420, 140),
      }}>
        <div style={{ display: "flex", gap: 10, alignItems: "flex-end" }}>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Ask: 'What should I eat?' or 'Am I hitting protein?'…"
            rows={1}
            style={{
              flex: 1, padding: "13px 16px", borderRadius: 18, border: `2px solid ${t.border}`,
              background: t.card2, color: t.text, fontSize: 14, fontWeight: 500, outline: "none",
              fontFamily: "'DM Sans',sans-serif", resize: "none", maxHeight: 100,
              transition: prefersReducedMotion ? "none" : `border-color 200ms ${MOTION_EASE_GENTLE}, box-shadow 200ms ${MOTION_EASE_GENTLE}, transform 200ms ${MOTION_EASE_GENTLE}`,
              lineHeight: 1.4,
            }}
            onFocus={e => {
              e.target.style.borderColor = "#7c6ff7";
              e.target.style.boxShadow = "0 0 0 4px rgba(124,111,247,0.12)";
              e.target.style.transform = "translateY(-1px)";
            }}
            onBlur={e => {
              e.target.style.borderColor = t.border;
              e.target.style.boxShadow = "none";
              e.target.style.transform = "translateY(0)";
            }}
          />
          <button onClick={() => sendMessage()} disabled={loading || !input.trim()} style={{
            width: 46, height: 46, borderRadius: 14, border: "none", flexShrink: 0,
            background: input.trim() ? "linear-gradient(135deg,#7c6ff7,#a78bfa)" : t.card2,
            cursor: input.trim() ? "pointer" : "default",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: input.trim() ? "0 4px 16px rgba(124,111,247,0.4)" : "none",
            transition: prefersReducedMotion ? "none" : `transform 180ms ${MOTION_EASE_GENTLE}, box-shadow 180ms ${MOTION_EASE_GENTLE}, background 180ms ${MOTION_EASE_GENTLE}`,
          }}
            onMouseEnter={e => {
              if (!input.trim()) return;
              e.currentTarget.style.transform = "translateY(-2px)";
              e.currentTarget.style.boxShadow = "0 12px 24px rgba(124,111,247,0.36)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = input.trim() ? "0 4px 16px rgba(124,111,247,0.4)" : "none";
            }}>
            <Send size={18} color={input.trim() ? "#fff" : t.muted} />
          </button>
        </div>
        <div style={{ fontSize: 11, color: t.muted, marginTop: 7, textAlign: "center" }}>
          Press Enter to send · Works 100% offline 🚀
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// LAYOUT
// ─────────────────────────────────────────────
function Layout() {
  const t = useTheme();
  const isDesktop = useDesktopLayout();
  const {page} = useApp();
  const prefersReducedMotion = usePrefersReducedMotion();
  const pages = {
    "dashboard":<Dashboard/>, "food-search":<FoodSearch/>,
    "meal-tracker":<MealTracker/>, "coach":<CoachPage/>,
    "exercise":<ExercisePage/>, "gut-garden":<GutGardenPage/>,
    "history":<HistoryPage/>, "profile":<ProfilePage/>,
  };
  return (
    <div style={{minHeight:"100vh",background:t.bg}}>
      {isDesktop && <Sidebar/>}
      <main style={{
        minHeight:"100vh",
        minWidth:0,
        marginLeft:isDesktop ? SIDEBAR_WIDTH : 0,
        paddingBottom:isDesktop ? 0 : MOBILE_NAV_HEIGHT,
      }}>
        <div key={page} style={{minHeight:"100vh",animation:getMotionAnimation(prefersReducedMotion, "pageSwapIn", 420)}}>
          {pages[page]||<Dashboard/>}
        </div>
      </main>
      {!isDesktop && <MobileNav/>}
    </div>
  );
}

// ─────────────────────────────────────────────
// ROOT
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// APP SHELL
// ─────────────────────────────────────────────
function AppContent() {
  const {auth, authReady} = useApp();
  const t = useTheme();

  if (!authReady) {
    return (
      <div style={{background:t.bg,minHeight:"100vh",transition:"background 0.3s",fontFamily:"'DM Sans',sans-serif",display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
        <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,color:t.text}}>
          <div style={{width:52,height:52,borderRadius:18,background:"linear-gradient(135deg,#7c6ff7,#a78bfa)",display:"flex",alignItems:"center",justifyContent:"center",boxShadow:"0 18px 38px rgba(124,111,247,0.28)"}}>
            <Loader2 size={24} color="#fff" style={{animation:"spin 1s linear infinite"}} />
          </div>
          <div style={{fontSize:14,fontWeight:700}}>Restoring your secure session…</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{background:t.bg,minHeight:"100vh",transition:"background 0.3s",fontFamily:"'DM Sans',sans-serif"}}>
      {auth ? <Layout/> : <AuthPage/>}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800;900&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Manrope:wght@400;500;600;700;800&display=swap');
        :root {
          --ease-smooth: cubic-bezier(0.22, 1, 0.36, 1);
          --ease-gentle: cubic-bezier(0.4, 0, 0.2, 1);
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { overflow-x: hidden; }
        button { transform-origin: center; }
        button:active { transform: translateY(1px) scale(0.985); }
        button:disabled { transform: none !important; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(124,111,247,0.3); border-radius: 3px; }
        @keyframes slideUp {
          from { transform: translateY(30px); opacity: 0; }
          to   { transform: translateY(0);    opacity: 1; }
        }
        @keyframes slideInRight {
          from { transform: translateX(30px); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        @keyframes wave {
          from { transform: scaleY(0.4); }
          to   { transform: scaleY(1.2); }
        }
        @keyframes bounce {
          from { transform: translateY(0); opacity: 0.4; }
          to   { transform: translateY(-6px); opacity: 1; }
        }
        @keyframes pulse {
          0%   { box-shadow: 0 0 0 0 rgba(239,68,68,0.5); }
          70%  { box-shadow: 0 0 0 10px rgba(239,68,68,0); }
          100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); }
        }
        @keyframes surfaceRiseIn {
          from { opacity: 0; transform: translateY(20px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes pageSwapIn {
          from { opacity: 0; transform: translateY(18px) scale(0.992); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes heroRiseIn {
          from { opacity: 0; transform: translateY(28px) scale(0.992); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes listItemIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes chatInLeft {
          from { opacity: 0; transform: translateY(12px) translateX(-8px); }
          to { opacity: 1; transform: translateY(0) translateX(0); }
        }
        @keyframes chatInRight {
          from { opacity: 0; transform: translateY(12px) translateX(8px); }
          to { opacity: 1; transform: translateY(0) translateX(0); }
        }
        @keyframes typingPulse {
          from { transform: translateY(0) scale(0.9); opacity: 0.38; }
          to { transform: translateY(-3px) scale(1); opacity: 1; }
        }
        @keyframes softPulse {
          0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(124,111,247,0.22); }
          70% { transform: scale(1.06); box-shadow: 0 0 0 10px rgba(124,111,247,0); }
          100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(124,111,247,0); }
        }
        @keyframes gardenSway {
          0% { transform: translateX(-50%) rotate(-2deg); }
          50% { transform: translateX(-50%) rotate(2deg); }
          100% { transform: translateX(-50%) rotate(-2deg); }
        }
        @keyframes plantGrowIn {
          0% { opacity: 0; transform: translateX(-50%) scale(0.2); filter: saturate(0.6); }
          55% { opacity: 1; transform: translateX(-50%) scale(1.08); filter: saturate(1.08); }
          100% { opacity: 1; transform: translateX(-50%) scale(1); filter: saturate(1); }
        }
        @keyframes petalPulse {
          0% { transform: scale(1); }
          50% { transform: scale(1.06); }
          100% { transform: scale(1); }
        }
        @keyframes rainFall {
          0% { transform: translateY(-24px); opacity: 0; }
          20% { opacity: 0.72; }
          100% { transform: translateY(320px); opacity: 0; }
        }
        @keyframes butterflyFloat {
          0% { transform: translate(0, 0) scale(1); opacity: 0.6; }
          25% { transform: translate(20px, -8px) scale(1.06); opacity: 0.9; }
          50% { transform: translate(36px, 2px) scale(1); opacity: 0.72; }
          75% { transform: translate(18px, 10px) scale(1.06); opacity: 0.86; }
          100% { transform: translate(0, 0) scale(1); opacity: 0.6; }
        }
        @keyframes lightDrift {
          0% { transform: translateX(-12px); opacity: 0.7; }
          50% { transform: translateX(12px); opacity: 1; }
          100% { transform: translateX(-12px); opacity: 0.7; }
        }
        @keyframes achievementBloom {
          0% { transform: scale(0.85); opacity: 0; }
          65% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes biomeMorphFlash {
          0% { opacity: 0; transform: scale(0.96); }
          45% { opacity: 1; transform: scale(1.02); }
          100% { opacity: 0; transform: scale(1.06); }
        }
        @keyframes microbeFloat {
          0% { transform: translateY(0) scale(0.9); opacity: 0.4; }
          50% { transform: translateY(-8px) scale(1.1); opacity: 1; }
          100% { transform: translateY(0) scale(0.9); opacity: 0.4; }
        }
        @keyframes modalFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes modalFadeOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        @keyframes modalSheetIn {
          from { opacity: 0; transform: translateY(22px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes modalSheetOut {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(18px) scale(0.985); }
        }
        @keyframes scanSweep {
          from { transform: translateX(0) skewX(-18deg); }
          to { transform: translateX(420%) skewX(-18deg); }
        }
        input::-webkit-inner-spin-button { display: none; }
        @media (prefers-reduced-motion: reduce) {
          html:focus-within { scroll-behavior: auto; }
          *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>
      <AppContent/>
      <Toasts/>
    </AppProvider>
  );
}
