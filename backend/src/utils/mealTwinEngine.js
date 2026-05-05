const MEAL_TWIN_CATALOG = [
  {
    name: "Masala oats upma + 2 egg bhurji",
    tasteProfile: "spicy",
    kcal: 500,
    protein_g: 27,
    carbs_g: 47,
    fat_g: 20,
    fiber_g: 8,
    sat_fat_g: 5,
    sodium_mg: 540,
    micronutrient_score: 9,
    prep_time_min: 10,
    skill_level: "beginner",
    cost_tier: "budget",
    indian_context: true,
    appeal_note: "Masaledar, filling, and very close to noodle-style comfort food.",
  },
  {
    name: "Veg dalia pulao + masala omelette strips",
    tasteProfile: "savory",
    kcal: 510,
    protein_g: 25,
    carbs_g: 54,
    fat_g: 19,
    fiber_g: 7,
    sat_fat_g: 5,
    sodium_mg: 520,
    micronutrient_score: 8,
    prep_time_min: 12,
    skill_level: "beginner",
    cost_tier: "budget",
    indian_context: true,
    appeal_note: "Desi pulao flavor with omelette texture keeps it satisfying, not bland.",
  },
  {
    name: "Moong dal chilla paneer roll",
    tasteProfile: "savory",
    kcal: 490,
    protein_g: 30,
    carbs_g: 42,
    fat_g: 18,
    fiber_g: 8,
    sat_fat_g: 6,
    sodium_mg: 460,
    micronutrient_score: 8,
    prep_time_min: 15,
    skill_level: "intermediate",
    cost_tier: "mid",
    indian_context: true,
    appeal_note: "Street-style roll vibe with better protein and fiber density.",
  },
  {
    name: "Paneer bhurji millet toast",
    tasteProfile: "savory",
    kcal: 530,
    protein_g: 28,
    carbs_g: 41,
    fat_g: 24,
    fiber_g: 6,
    sat_fat_g: 7,
    sodium_mg: 510,
    micronutrient_score: 7,
    prep_time_min: 11,
    skill_level: "beginner",
    cost_tier: "mid",
    indian_context: true,
    appeal_note: "Creamy-spicy bhurji feel with cleaner carbs from millet toast.",
  },
  {
    name: "Sprouts bhel with roasted peanuts and dahi",
    tasteProfile: "spicy",
    kcal: 430,
    protein_g: 19,
    carbs_g: 45,
    fat_g: 16,
    fiber_g: 10,
    sat_fat_g: 3,
    sodium_mg: 390,
    micronutrient_score: 9,
    prep_time_min: 8,
    skill_level: "beginner",
    cost_tier: "budget",
    indian_context: true,
    appeal_note: "Chatpata bhel style with crunch and cooling dahi.",
  },
  {
    name: "Chicken tikka wrap with whole wheat roti",
    tasteProfile: "spicy",
    kcal: 560,
    protein_g: 36,
    carbs_g: 44,
    fat_g: 22,
    fiber_g: 7,
    sat_fat_g: 6,
    sodium_mg: 650,
    micronutrient_score: 8,
    prep_time_min: 15,
    skill_level: "intermediate",
    cost_tier: "mid",
    indian_context: true,
    appeal_note: "Dhaba-style spicy wrap feel with strong protein upgrade.",
  },
  {
    name: "Poha with soya granules and peanuts",
    tasteProfile: "savory",
    kcal: 470,
    protein_g: 22,
    carbs_g: 56,
    fat_g: 14,
    fiber_g: 7,
    sat_fat_g: 3,
    sodium_mg: 420,
    micronutrient_score: 8,
    prep_time_min: 10,
    skill_level: "beginner",
    cost_tier: "budget",
    indian_context: true,
    appeal_note: "Classic poha taste with higher protein and better fullness.",
  },
  {
    name: "Ragi dosa with sambar and egg podi",
    tasteProfile: "savory",
    kcal: 520,
    protein_g: 24,
    carbs_g: 58,
    fat_g: 17,
    fiber_g: 9,
    sat_fat_g: 4,
    sodium_mg: 500,
    micronutrient_score: 9,
    prep_time_min: 14,
    skill_level: "intermediate",
    cost_tier: "budget",
    indian_context: true,
    appeal_note: "South Indian comfort plate with stronger fiber and micronutrient profile.",
  },
  {
    name: "Shahi tofu matar with jeera rice",
    tasteProfile: "savory",
    kcal: 580,
    protein_g: 27,
    carbs_g: 61,
    fat_g: 21,
    fiber_g: 8,
    sat_fat_g: 5,
    sodium_mg: 560,
    micronutrient_score: 8,
    prep_time_min: 18,
    skill_level: "advanced",
    cost_tier: "premium",
    indian_context: true,
    appeal_note: "Rich curry style meal without excessive saturated fat.",
  },
];

const SKILL_RANK = { beginner: 1, intermediate: 2, advanced: 3 };
const TASTE_MATCH_SCORE = {
  exact: 94,
  adjacent: 82,
};

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function within(value, target, tolerance) {
  return Math.abs(value - target) <= tolerance;
}

function toDeltaLabel(amount, unit = "") {
  const rounded = Math.round(amount * 10) / 10;
  if (rounded > 0) return `+${rounded}${unit}`;
  if (rounded < 0) return `${rounded}${unit}`;
  return `0${unit}`;
}

function inferTasteProfile(mealName = "", fallback = "savory") {
  const text = String(mealName).toLowerCase();
  if (/(chilli|masala|spicy|schezwan|tandoori)/.test(text)) return "spicy";
  if (/(halwa|kheer|sweet|chocolate|dessert|shahi tukda)/.test(text)) return "sweet";
  if (/(khichdi|plain|boiled|light)/.test(text)) return "neutral";
  return fallback || "savory";
}

function isNutritionallySuperior(original, twin) {
  const improvements = [];
  if (twin.protein_g > original.protein_g) improvements.push("protein");
  if (twin.fiber_g > original.fiber_g) improvements.push("fiber");
  if (twin.micronutrient_score > original.micronutrient_score) improvements.push("micronutrients");
  if (twin.sat_fat_g < original.sat_fat_g) improvements.push("sat_fat");
  return improvements.length >= 2;
}

function buildDeltaSummary(original, twin) {
  const proteinDelta = twin.protein_g - original.protein_g;
  const fiberDelta = twin.fiber_g - original.fiber_g;
  const sodiumDelta = twin.sodium_mg - original.sodium_mg;
  const kcalDelta = twin.kcal - original.kcal;

  return [
    `${toDeltaLabel(proteinDelta, "g")} protein`,
    `${toDeltaLabel(fiberDelta, "g")} fiber`,
    `${toDeltaLabel(sodiumDelta, "mg")} sodium`,
    `${toDeltaLabel(kcalDelta)} kcal`,
  ].join(", ");
}

function deriveWhyBetter(original, twin) {
  return `${twin.appeal_note} Compared to the original, this gives better macro quality and nutrition density while keeping a similar desi flavor experience.`;
}

function scoreTasteMatch(inputTaste, candidateTaste) {
  if (inputTaste === candidateTaste) return TASTE_MATCH_SCORE.exact;
  const adjacentPairs = new Set(["savory:spicy", "spicy:savory", "neutral:savory", "savory:neutral"]);
  return adjacentPairs.has(`${inputTaste}:${candidateTaste}`)
    ? TASTE_MATCH_SCORE.adjacent
    : 60;
}

function buildMealTwins(payload) {
  const original = {
    name: String(payload.meal_name || "Logged meal"),
    kcal: Math.round(toNumber(payload.estimated_kcal, 0)),
    protein_g: toNumber(payload.macros?.protein_g, 0),
    carbs_g: toNumber(payload.macros?.carbs_g, 0),
    fat_g: toNumber(payload.macros?.fat_g, 0),
    fiber_g: toNumber(payload.macros?.fiber_g, 1),
    sat_fat_g: toNumber(payload.macros?.sat_fat_g, 7),
    sodium_mg: toNumber(payload.macros?.sodium_mg, 900),
    micronutrient_score: toNumber(payload.macros?.micronutrient_score, 5),
    prep_time_min: toNumber(payload.prep_time_min, 12),
    skill_level: payload.user_skill_level || "beginner",
    cost_tier: payload.cost_tier || "budget",
    taste_profile: inferTasteProfile(payload.meal_name, payload.taste_profile || "savory"),
    indian_context: payload.indian_context !== false,
  };

  const maxPrepTime = original.prep_time_min + 5;
  const minPrepTime = Math.max(1, original.prep_time_min - 5);
  const allowedSkill = SKILL_RANK[original.skill_level] || 1;

  const candidates = MEAL_TWIN_CATALOG
    .filter((item) => item.indian_context && original.indian_context)
    .filter((item) => item.cost_tier === original.cost_tier)
    .filter((item) => SKILL_RANK[item.skill_level] <= allowedSkill)
    .filter((item) => item.prep_time_min >= minPrepTime && item.prep_time_min <= maxPrepTime)
    .filter((item) => within(item.kcal, original.kcal, 100))
    .filter((item) => scoreTasteMatch(original.taste_profile, item.tasteProfile) >= 82)
    .filter((item) => isNutritionallySuperior(original, item))
    .map((item) => ({
      ...item,
      taste_match_score: scoreTasteMatch(original.taste_profile, item.tasteProfile),
    }))
    .sort((a, b) => {
      const qualityA = a.protein_g + a.fiber_g + a.micronutrient_score - a.sat_fat_g;
      const qualityB = b.protein_g + b.fiber_g + b.micronutrient_score - b.sat_fat_g;
      if (qualityB !== qualityA) return qualityB - qualityA;
      return b.taste_match_score - a.taste_match_score;
    })
    .slice(0, 2)
    .map((item) => ({
      name: item.name,
      kcal: item.kcal,
      protein_g: item.protein_g,
      fiber_g: item.fiber_g,
      prep_time_min: item.prep_time_min,
      delta_summary: buildDeltaSummary(original, item),
      why_better: deriveWhyBetter(original, item),
      taste_match_score: item.taste_match_score,
    }));

  return {
    original: {
      name: original.name,
      kcal: original.kcal,
      protein_g: original.protein_g,
    },
    twins: candidates,
  };
}

module.exports = {
  buildMealTwins,
};
