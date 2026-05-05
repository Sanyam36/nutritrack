const ExerciseLog = require("../models/ExerciseLog");
const MealLog = require("../models/MealLog");
const asyncHandler = require("../middleware/asyncHandler");
const { resolveDate, shiftDate } = require("../utils/date");
const { syncDailyProgress } = require("../utils/progress");
const { recommendExercisePlan } = require("../utils/exerciseRecommendationEngine");
const { AppError, sendSuccess } = require("../utils/response");

function readNumericInput(source, ...keys) {
  for (const key of keys) {
    if (source[key] === undefined || source[key] === null || source[key] === "") {
      continue;
    }

    const value = Number(source[key]);

    if (Number.isFinite(value)) {
      return value;
    }
  }

  return undefined;
}

function readStringInput(source, ...keys) {
  for (const key of keys) {
    if (typeof source[key] === "string" && source[key].trim()) {
      return source[key].trim();
    }
  }

  return undefined;
}

function getFoodsConsumedToday(bodyFoods, mealLogs) {
  if (Array.isArray(bodyFoods) && bodyFoods.length > 0) {
    return bodyFoods;
  }

  return mealLogs.flatMap((mealLog) =>
    (mealLog.foods || []).map((food) => ({
      name: food.name,
      mealType: mealLog.mealType,
      calories: food.calories,
    }))
  );
}

const recommendExercise = asyncHandler(async (req, res) => {
  const date = resolveDate(req.body.date || req.query.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  const [progress, mealLogs, recentExerciseLogs] = await Promise.all([
    syncDailyProgress(req.user._id, date),
    MealLog.find({ userId: req.user._id, date }).lean(),
    ExerciseLog.find({
      userId: req.user._id,
      date: { $gte: shiftDate(date, -20), $lte: date },
    })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
  ]);

  const recommendation = recommendExercisePlan({
    date,
    goal: readStringInput(req.body, "goal") || req.user.goal,
    caloriesConsumed:
      readNumericInput(req.body, "caloriesConsumed", "calories_consumed") ??
      progress?.caloriesConsumed ??
      0,
    calorieGoal:
      readNumericInput(req.body, "calorieGoal", "calorie_goal") ?? req.user.calorieGoal ?? 0,
    caloriesBurnedToday:
      readNumericInput(req.body, "caloriesBurnedToday", "calories_burned_today") ??
      progress?.caloriesBurned ??
      0,
    weight: readNumericInput(req.body, "weight") ?? req.user.weight,
    height: readNumericInput(req.body, "height") ?? req.user.height,
    activityLevel:
      readStringInput(req.body, "activityLevel", "activity_level") || req.user.activityLevel,
    availableMinutes: readNumericInput(req.body, "availableMinutes", "available_minutes"),
    equipmentAccess: readStringInput(req.body, "equipmentAccess", "equipment_access"),
    protein: readNumericInput(req.body, "protein") ?? progress?.protein ?? 0,
    carbs: readNumericInput(req.body, "carbs") ?? progress?.carbs ?? 0,
    fat: readNumericInput(req.body, "fat") ?? progress?.fat ?? 0,
    foodsConsumedToday: getFoodsConsumedToday(
      req.body.foodsConsumedToday || req.body.foods_consumed_today,
      mealLogs
    ),
    recentExerciseLogs,
  });

  return sendSuccess(
    res,
    {
      date,
      ...recommendation,
    },
    "Exercise recommendation generated successfully."
  );
});

module.exports = {
  recommendExercise,
};
