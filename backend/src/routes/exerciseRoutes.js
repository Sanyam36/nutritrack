const express = require("express");
const { body, param, query } = require("express-validator");

const exerciseController = require("../controllers/exerciseController");
const exerciseRecommendationController = require("../controllers/exerciseRecommendationController");
const { protect } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();

router.use(protect);

router.post(
  "/recommend-exercise",
  [
    body("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    body("goal").optional().isIn(["fat_loss", "muscle_gain", "maintenance", "lose", "gain", "maintain"]),
    body("caloriesConsumed").optional().isFloat({ min: 0 }),
    body("calories_consumed").optional().isFloat({ min: 0 }),
    body("calorieGoal").optional().isFloat({ min: 1000 }),
    body("calorie_goal").optional().isFloat({ min: 1000 }),
    body("caloriesBurnedToday").optional().isFloat({ min: 0 }),
    body("calories_burned_today").optional().isFloat({ min: 0 }),
    body("weight").optional().isFloat({ min: 20, max: 350 }),
    body("height").optional().isFloat({ min: 100, max: 260 }),
    body("protein").optional().isFloat({ min: 0 }),
    body("carbs").optional().isFloat({ min: 0 }),
    body("fat").optional().isFloat({ min: 0 }),
    body("activityLevel")
      .optional()
      .isIn(["low", "sedentary", "light", "moderate", "active", "high", "veryActive", "very_active"]),
    body("activity_level")
      .optional()
      .isIn(["low", "sedentary", "light", "moderate", "active", "high", "veryActive", "very_active"]),
    body("availableMinutes").optional().isInt({ min: 10, max: 60 }),
    body("available_minutes").optional().isInt({ min: 10, max: 60 }),
    body("equipmentAccess").optional().isIn(["home", "gym", "outdoor", "pool", "both"]),
    body("equipment_access").optional().isIn(["home", "gym", "outdoor", "pool", "both"]),
    body("foodsConsumedToday").optional().isArray(),
    body("foods_consumed_today").optional().isArray(),
    validate,
  ],
  exerciseRecommendationController.recommendExercise
);

router.get(
  "/",
  [query("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/), validate],
  exerciseController.getExerciseLogs
);

router.post(
  "/",
  [
    body("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    body("exercises").isArray({ min: 1 }),
    body("exercises.*.name").trim().isLength({ min: 2, max: 80 }),
    body("exercises.*.duration").isFloat({ min: 1 }),
    body("exercises.*.caloriesBurned").isFloat({ min: 0 }),
    body("exercises.*.category").trim().isLength({ min: 2, max: 40 }),
    validate,
  ],
  exerciseController.createExerciseLog
);

router.delete("/:id", [param("id").isMongoId(), validate], exerciseController.deleteExerciseLog);

module.exports = router;
