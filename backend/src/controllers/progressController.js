const DailyProgress = require("../models/DailyProgress");
const MealLog = require("../models/MealLog");
const ExerciseLog = require("../models/ExerciseLog");
const asyncHandler = require("../middleware/asyncHandler");
const { resolveDate } = require("../utils/date");
const { buildProgressStats, getProgressWindow, syncDailyProgress } = require("../utils/progress");
const { AppError, sendSuccess } = require("../utils/response");

const getHistory = asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 365);
  await syncDailyProgress(req.user._id);
  const history = await getProgressWindow(req.user._id, days);

  return sendSuccess(res, { days, history }, "Progress history fetched successfully.");
});

const getTodaySummary = asyncHandler(async (req, res) => {
  const progress = await syncDailyProgress(req.user._id);
  const [meals, exerciseLogs] = await Promise.all([
    MealLog.find({ userId: req.user._id, date: progress.date }).sort({ mealType: 1 }),
    ExerciseLog.find({ userId: req.user._id, date: progress.date }).sort({ createdAt: -1 }),
  ]);

  return sendSuccess(
    res,
    {
      date: progress.date,
      calorieGoal: req.user.calorieGoal,
      progress,
      meals,
      exerciseLogs,
    },
    "Today's summary fetched successfully."
  );
});

const getStats = asyncHandler(async (req, res) => {
  await syncDailyProgress(req.user._id);
  const stats = await buildProgressStats(req.user._id);

  return sendSuccess(res, stats, "Progress stats fetched successfully.");
});

const updateWater = asyncHandler(async (req, res) => {
  const date = resolveDate(req.body.date);

  if (!date) {
    throw new AppError("Date must use YYYY-MM-DD format.", 400);
  }

  await syncDailyProgress(req.user._id, date);

  const progress = await DailyProgress.findOne({ userId: req.user._id, date });
  progress.waterIntake = Number(req.body.waterIntake);
  await progress.save();

  return sendSuccess(res, { progress }, "Water intake updated successfully.");
});

module.exports = {
  getHistory,
  getStats,
  getTodaySummary,
  updateWater,
};
