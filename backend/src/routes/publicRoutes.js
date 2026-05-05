const express = require("express");
const { body, param, query } = require("express-validator");

const foodReferenceController = require("../controllers/foodReferenceController");
const recipeController = require("../controllers/recipeController");
const mealTwinController = require("../controllers/mealTwinController");
const { validate } = require("../middleware/validate");

const router = express.Router();

router.get(
  "/foods/reference",
  [
    query("search").optional().isString().isLength({ max: 80 }),
    query("category").optional().isString().isLength({ max: 80 }),
    query("limit").optional().isInt({ min: 1, max: 3000 }).toInt(),
    validate,
  ],
  foodReferenceController.getReferenceFoods
);

router.get(
  "/foods/reference/database",
  foodReferenceController.getReferenceDatabaseSummary
);

router.get(
  "/foods/reference/categories",
  foodReferenceController.getReferenceCategories
);

router.get(
  "/foods/reference/:id",
  [param("id").isMongoId(), validate],
  foodReferenceController.getReferenceFoodById
);

router.post(
  "/meals/twins",
  [
    body("meal_name").trim().isLength({ min: 2, max: 120 }),
    body("estimated_kcal").isInt({ min: 50, max: 3000 }).toInt(),
    body("macros").isObject(),
    body("macros.protein_g").optional().isFloat({ min: 0, max: 300 }),
    body("macros.carbs_g").optional().isFloat({ min: 0, max: 500 }),
    body("macros.fat_g").optional().isFloat({ min: 0, max: 300 }),
    body("macros.fiber_g").optional().isFloat({ min: 0, max: 100 }),
    body("macros.sat_fat_g").optional().isFloat({ min: 0, max: 100 }),
    body("macros.sodium_mg").optional().isFloat({ min: 0, max: 8000 }),
    body("prep_time_min").isInt({ min: 1, max: 90 }).toInt(),
    body("user_skill_level").isIn(["beginner", "intermediate", "advanced"]),
    body("cost_tier").isIn(["budget", "mid", "premium"]),
    body("taste_profile").optional().isIn(["savory", "sweet", "spicy", "neutral"]),
    body("indian_context").isBoolean(),
    validate,
  ],
  mealTwinController.generateMealTwins
);

router.post(
  "/recipes/import",
  [
    body("url")
      .trim()
      .isLength({ min: 10, max: 2000 })
      .isURL({ protocols: ["http", "https"], require_protocol: true }),
    body("servings").optional().isInt({ min: 1, max: 24 }).toInt(),
    validate,
  ],
  recipeController.importRecipe
);

module.exports = router;
