const FoodItem = require("../models/FoodItem");
const MealLog = require("../models/MealLog");
const asyncHandler = require("../middleware/asyncHandler");
const { resolveDate } = require("../utils/date");
const { syncDailyProgress } = require("../utils/progress");
const { AppError, sendSuccess } = require("../utils/response");

const MEAL_ORDER = ["breakfast", "lunch", "dinner", "snacks"];

function round(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

async function findAccessibleFood(foodItemId, userId) {
  return FoodItem.findOne({
    _id: foodItemId,
    $or: [{ isCustom: false }, { createdBy: userId }],
  });
}

function buildMealItem(food, quantity, unit) {
  const ratio = Number(quantity) / 100;

  return {
    foodItem: food._id,
    name: food.name,
    quantity: Number(quantity),
    unit: unit || food.servingUnit,
    calories: round(food.calories * ratio),
    protein: round(food.protein * ratio),
    carbs: round(food.carbs * ratio),
    fat: round(food.fat * ratio),
  };
}

const getMeals = asyncHandler(async (req, res) => {
  const date = resolveDate(req.query.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  const meals = await MealLog.find({ userId: req.user._id, date }).sort({
    mealType: 1,
    createdAt: 1,
  });

  const orderedMeals = MEAL_ORDER.map((mealType) => meals.find((meal) => meal.mealType === mealType)).filter(
    Boolean
  );

  return sendSuccess(res, { date, meals: orderedMeals }, "Meals fetched successfully.");
});

const createMeal = asyncHandler(async (req, res) => {
  const date = resolveDate(req.body.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  const food = await findAccessibleFood(req.body.foodItemId, req.user._id);
  if (!food) {
    throw new AppError("Food item not found.", 404);
  }

  const foodEntry = buildMealItem(food, req.body.quantity, req.body.unit);

  let mealLog = await MealLog.findOne({
    userId: req.user._id,
    date,
    mealType: req.body.mealType,
  });

  if (!mealLog) {
    mealLog = new MealLog({
      userId: req.user._id,
      date,
      mealType: req.body.mealType,
      foods: [foodEntry],
    });
  } else {
    mealLog.foods.push(foodEntry);
  }

  await mealLog.save();
  const progress = await syncDailyProgress(req.user._id, date);

  return sendSuccess(
    res,
    { meal: mealLog, progress },
    "Meal logged successfully.",
    201
  );
});

const updateMealEntry = asyncHandler(async (req, res) => {
  const mealLog = await MealLog.findOne({
    userId: req.user._id,
    "foods._id": req.params.id,
  });

  if (!mealLog) {
    throw new AppError("Meal entry not found.", 404);
  }

  const foodEntry = mealLog.foods.id(req.params.id);
  const ratio = Number(req.body.quantity) / Number(foodEntry.quantity);

  foodEntry.quantity = Number(req.body.quantity);
  if (req.body.unit) {
    foodEntry.unit = req.body.unit;
  }
  foodEntry.calories = round(foodEntry.calories * ratio);
  foodEntry.protein = round(foodEntry.protein * ratio);
  foodEntry.carbs = round(foodEntry.carbs * ratio);
  foodEntry.fat = round(foodEntry.fat * ratio);

  await mealLog.save();
  const progress = await syncDailyProgress(req.user._id, mealLog.date);

  return sendSuccess(res, { meal: mealLog, progress }, "Meal entry updated successfully.");
});

const deleteMealEntry = asyncHandler(async (req, res) => {
  const mealLog = await MealLog.findOne({
    userId: req.user._id,
    "foods._id": req.params.id,
  });

  if (!mealLog) {
    throw new AppError("Meal entry not found.", 404);
  }

  mealLog.foods.pull({ _id: req.params.id });

  if (mealLog.foods.length === 0) {
    const { date } = mealLog;
    await mealLog.deleteOne();
    const progress = await syncDailyProgress(req.user._id, date);
    return sendSuccess(res, { meal: null, progress }, "Meal entry deleted successfully.");
  }

  await mealLog.save();
  const progress = await syncDailyProgress(req.user._id, mealLog.date);

  return sendSuccess(res, { meal: mealLog, progress }, "Meal entry deleted successfully.");
});

const getMealSummary = asyncHandler(async (req, res) => {
  const date = resolveDate(req.query.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  const meals = await MealLog.find({ userId: req.user._id, date }).sort({ mealType: 1 });
  const totals = meals.reduce(
    (summary, meal) => {
      summary.calories += meal.totalCalories;
      summary.protein += meal.totalProtein;
      summary.carbs += meal.totalCarbs;
      summary.fat += meal.totalFat;
      summary.byMeal.push({
        id: meal._id,
        mealType: meal.mealType,
        totalCalories: meal.totalCalories,
        totalProtein: meal.totalProtein,
        totalCarbs: meal.totalCarbs,
        totalFat: meal.totalFat,
        foodCount: meal.foods.length,
      });
      return summary;
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0, byMeal: [] }
  );

  return sendSuccess(
    res,
    {
      date,
      calorieGoal: req.user.calorieGoal,
      remainingCalories: round(req.user.calorieGoal - totals.calories),
      totals: {
        calories: round(totals.calories),
        protein: round(totals.protein),
        carbs: round(totals.carbs),
        fat: round(totals.fat),
      },
      meals: totals.byMeal,
    },
    "Meal summary fetched successfully."
  );
});

module.exports = {
  createMeal,
  deleteMealEntry,
  getMealSummary,
  getMeals,
  updateMealEntry,
};
