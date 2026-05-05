function round1(value) {
  return Math.round(Number(value || 0) * 10) / 10;
}

function buildMacroSplit(calories, split) {
  const safeCalories = Math.max(0, Number(calories) || 0);
  return {
    protein: round1((safeCalories * split.protein) / 4),
    carbs: round1((safeCalories * split.carbs) / 4),
    fat: round1((safeCalories * split.fat) / 9),
  };
}

function includesAny(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword));
}

function pickMacroProfile(food) {
  const name = String(food.name || "").toLowerCase();
  const category = String(food.category || "").toLowerCase();
  const searchable = `${name} ${category}`;

  if (includesAny(searchable, ["black coffee", "black tea"])) {
    return { protein: 0, carbs: 0, fat: 0 };
  }

  if (includesAny(searchable, ["ghee", "butter", "lard", "tallow", "fish oil", "vegetable oils", "vegetable oil"])) {
    return { protein: 0, carbs: 0, fat: 1 };
  }

  if (includesAny(searchable, ["refined sugar", "lactose", "fructose", "maltose", "glucose", "dextrose", "maple sugar", "molasses", "honey", "sugar cane", "sugar beets", "raw sugar", "isoglucose"])) {
    return { protein: 0, carbs: 0.98, fat: 0.02 };
  }

  if (includesAny(searchable, ["mayonnaise"])) {
    return { protein: 0.01, carbs: 0.03, fat: 0.96 };
  }

  if (includesAny(searchable, ["soy sauce"])) {
    return { protein: 0.4, carbs: 0.45, fat: 0.15 };
  }

  if (includesAny(searchable, ["barbecue sauce", "ketchup", "mustard", "salsa", "tartar sauce", "ranch dressing"])) {
    return { protein: 0.05, carbs: 0.75, fat: 0.2 };
  }

  if (includesAny(searchable, ["avocado", "coconut"])) {
    return { protein: 0.05, carbs: 0.2, fat: 0.75 };
  }

  if (includesAny(searchable, ["dates", "jelly beans", "haribo", "wine gums", "starburst"])) {
    return { protein: 0.02, carbs: 0.96, fat: 0.02 };
  }

  if (includesAny(searchable, ["snickers", "twix", "mars", "cadbury", "maltesers", "minstrels", "chocolate"])) {
    return { protein: 0.06, carbs: 0.5, fat: 0.44 };
  }

  if (includesAny(searchable, ["chips", "crisps", "popcorn", "hula hoops", "doritos", "mini cheddars"])) {
    return { protein: 0.06, carbs: 0.5, fat: 0.44 };
  }

  if (includesAny(searchable, ["juice", "soda", "cola", "sports drink"])) {
    return { protein: 0.01, carbs: 0.99, fat: 0 };
  }

  if (includesAny(searchable, ["skim milk"])) {
    return { protein: 0.38, carbs: 0.6, fat: 0.02 };
  }

  if (includesAny(searchable, ["milk", "yoghurt", "yogurt", "cream", "condensed milk", "evaporated milk"])) {
    return { protein: 0.2, carbs: 0.32, fat: 0.48 };
  }

  if (includesAny(searchable, ["cheese"])) {
    return { protein: 0.28, carbs: 0.05, fat: 0.67 };
  }

  if (includesAny(searchable, ["casein"])) {
    return { protein: 0.84, carbs: 0.08, fat: 0.08 };
  }

  if (includesAny(searchable, ["bacon", "pork belly", "lamb breast", "ribs", "duck breast", "minced pork", "lamb minced"])) {
    return { protein: 0.38, carbs: 0.02, fat: 0.6 };
  }

  if (includesAny(searchable, ["skinless", "lean", "turkey", "chicken light", "buffalo", "goat meat", "sirloin", "rump steak"])) {
    return { protein: 0.72, carbs: 0.02, fat: 0.26 };
  }

  if (includesAny(searchable, ["beef", "chicken", "lamb", "pork", "meat", "poultry"])) {
    return { protein: 0.58, carbs: 0.02, fat: 0.4 };
  }

  if (includesAny(searchable, ["edamame", "chick-peas", "lentils", "beans", "peas", "lupins", "pulses", "legumes", "hummus"])) {
    return { protein: 0.27, carbs: 0.65, fat: 0.08 };
  }

  if (includesAny(searchable, ["potato", "yam", "cassava", "sweet potatoes", "taro", "tubers", "roots"])) {
    return { protein: 0.07, carbs: 0.91, fat: 0.02 };
  }

  if (includesAny(searchable, ["oats", "rice", "quinoa", "millet", "wheat", "rye", "barley", "maize", "popcorn", "buckwheat", "flour", "bran", "grains", "cereals"])) {
    return { protein: 0.14, carbs: 0.76, fat: 0.1 };
  }

  if (includesAny(searchable, ["vegetables", "broccoli", "carrot", "cabbage", "spinach", "asparagus", "lettuce", "pumpkin", "cucumber", "cauliflower", "onion", "kale", "sprouts", "mushroom", "celery", "radish", "zucchini", "squash", "peppers", "artichoke"])) {
    return { protein: 0.2, carbs: 0.72, fat: 0.08 };
  }

  if (includesAny(searchable, ["fruits", "banana", "mango", "apple", "figs", "cherries", "lychee", "grapefruit", "kiwi", "apricot", "berries", "lemon", "lime", "clementines", "cranberries"])) {
    return { protein: 0.04, carbs: 0.92, fat: 0.04 };
  }

  if (includesAny(searchable, ["falafel", "spring rolls", "fried rice", "lasagna", "sushi", "noodles", "halva", "baklava", "nuggets", "platter", "global dishes"])) {
    return { protein: 0.18, carbs: 0.5, fat: 0.32 };
  }

  return { protein: 0.18, carbs: 0.6, fat: 0.22 };
}

function estimateReferenceNutrition(food) {
  const calories = Number(food.calories || 0);
  const split = pickMacroProfile(food);
  const macros = buildMacroSplit(calories, split);

  return {
    ...macros,
    hasCompleteMacros: true,
    macrosEstimated: true,
    nutritionCompleteness: "estimated_macros",
    macroSource: "estimated_from_reference_category",
  };
}

module.exports = {
  estimateReferenceNutrition,
};
