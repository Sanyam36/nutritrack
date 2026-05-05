const express = require("express");
const { body, param, query } = require("express-validator");

const mealController = require("../controllers/mealController");
const { protect } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();

router.use(protect);

router.get(
  "/summary",
  [query("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/), validate],
  mealController.getMealSummary
);

router.get(
  "/",
  [query("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/), validate],
  mealController.getMeals
);

router.post(
  "/",
  [
    body("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    body("mealType").isIn(["breakfast", "lunch", "dinner", "snacks"]),
    body("foodItemId").isMongoId(),
    body("quantity").isFloat({ min: 0.1 }),
    body("unit").optional().isString().isLength({ min: 1, max: 20 }),
    validate,
  ],
  mealController.createMeal
);

router.put(
  "/:id",
  [
    param("id").isMongoId(),
    body("quantity").isFloat({ min: 0.1 }),
    body("unit").optional().isString().isLength({ min: 1, max: 20 }),
    validate,
  ],
  mealController.updateMealEntry
);

router.delete("/:id", [param("id").isMongoId(), validate], mealController.deleteMealEntry);

module.exports = router;
