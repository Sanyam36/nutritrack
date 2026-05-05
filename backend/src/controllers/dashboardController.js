const asyncHandler = require("../middleware/asyncHandler");
const { buildProgressStats, getProgressWindow, syncDailyProgress } = require("../utils/progress");
const { sendSuccess } = require("../utils/response");

const getDashboard = asyncHandler(async (req, res) => {
  const today = await syncDailyProgress(req.user._id);
  const [weeklyChart, stats] = await Promise.all([
    getProgressWindow(req.user._id, 7),
    buildProgressStats(req.user._id),
  ]);

  const goalProgressPercent = req.user.calorieGoal
    ? Math.max(0, Math.min(100, Math.round((today.netCalories / req.user.calorieGoal) * 100)))
    : 0;

  return sendSuccess(
    res,
    {
      today: {
        calorieGoal: req.user.calorieGoal,
        caloriesConsumed: today.caloriesConsumed,
        caloriesBurned: today.caloriesBurned,
        netCalories: today.netCalories,
        protein: today.protein,
        carbs: today.carbs,
        fat: today.fat,
        waterIntake: today.waterIntake,
      },
      weeklyChart,
      goalProgress: {
        percent: goalProgressPercent,
        remainingCalories: Math.round(req.user.calorieGoal - today.netCalories),
      },
      streakCount: stats.streaks.current,
    },
    "Dashboard data fetched successfully."
  );
});

module.exports = {
  getDashboard,
};
