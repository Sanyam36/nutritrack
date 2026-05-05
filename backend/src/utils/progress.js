const MealLog = require("../models/MealLog");
const ExerciseLog = require("../models/ExerciseLog");
const DailyProgress = require("../models/DailyProgress");
const User = require("../models/User");
const { buildDateWindow, formatDate, shiftDate } = require("./date");

function round(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function toPlainProgress(progress, calorieGoal = 0) {
  return {
    id: progress._id,
    date: progress.date,
    caloriesConsumed: progress.caloriesConsumed,
    caloriesBurned: progress.caloriesBurned,
    netCalories: progress.netCalories,
    protein: progress.protein,
    carbs: progress.carbs,
    fat: progress.fat,
    waterIntake: progress.waterIntake,
    weight: progress.weight,
    goalMet: progress.goalMet,
    calorieGoal,
  };
}

async function syncDailyProgress(userId, date = formatDate()) {
  const [user, mealLogs, exerciseLogs, existingProgress] = await Promise.all([
    User.findById(userId).select("calorieGoal"),
    MealLog.find({ userId, date }).lean(),
    ExerciseLog.find({ userId, date }).lean(),
    DailyProgress.findOne({ userId, date }),
  ]);

  if (!user) {
    return null;
  }

  const caloriesConsumed = round(mealLogs.reduce((sum, meal) => sum + (meal.totalCalories || 0), 0));
  const protein = round(mealLogs.reduce((sum, meal) => sum + (meal.totalProtein || 0), 0));
  const carbs = round(mealLogs.reduce((sum, meal) => sum + (meal.totalCarbs || 0), 0));
  const fat = round(mealLogs.reduce((sum, meal) => sum + (meal.totalFat || 0), 0));
  const caloriesBurned = round(
    exerciseLogs.reduce((sum, session) => sum + (session.totalCaloriesBurned || 0), 0)
  );
  const netCalories = round(caloriesConsumed - caloriesBurned);

  const progress = existingProgress || new DailyProgress({ userId, date });
  progress.caloriesConsumed = caloriesConsumed;
  progress.caloriesBurned = caloriesBurned;
  progress.netCalories = netCalories;
  progress.protein = protein;
  progress.carbs = carbs;
  progress.fat = fat;
  progress.goalMet =
    user.calorieGoal > 0
      ? Math.abs(netCalories - user.calorieGoal) <= user.calorieGoal * 0.1
      : false;

  await progress.save();

  return toPlainProgress(progress, user.calorieGoal);
}

async function getProgressWindow(userId, days = 7, endDate = formatDate()) {
  const windowDates = buildDateWindow(days, endDate);
  const [user, progressLogs] = await Promise.all([
    User.findById(userId).select("calorieGoal").lean(),
    DailyProgress.find({
      userId,
      date: { $gte: windowDates[0], $lte: windowDates[windowDates.length - 1] },
    })
      .sort({ date: 1 })
      .lean(),
  ]);

  const progressMap = new Map(progressLogs.map((entry) => [entry.date, entry]));
  const calorieGoal = user?.calorieGoal || 0;

  return windowDates.map((date) => {
    const entry = progressMap.get(date);

    if (!entry) {
      return {
        date,
        caloriesConsumed: 0,
        caloriesBurned: 0,
        netCalories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        waterIntake: 0,
        weight: null,
        goalMet: false,
        calorieGoal,
      };
    }

    return toPlainProgress(entry, calorieGoal);
  });
}

function calculateCurrentStreak(entries) {
  if (!entries.length) {
    return 0;
  }

  const progressMap = new Map(entries.map((entry) => [entry.date, entry]));
  let streak = 0;
  let cursor = formatDate();

  while (progressMap.has(cursor) && progressMap.get(cursor).goalMet) {
    streak += 1;
    cursor = shiftDate(cursor, -1);
  }

  return streak;
}

function calculateLongestStreak(entries) {
  let longest = 0;
  let running = 0;
  let previousDate = null;

  entries
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date))
    .forEach((entry) => {
      const isConsecutive = previousDate && shiftDate(previousDate, 1) === entry.date;

      if (entry.goalMet) {
        running = isConsecutive ? running + 1 : 1;
        longest = Math.max(longest, running);
      } else {
        running = 0;
      }

      previousDate = entry.date;
    });

  return longest;
}

function calculateAverage(entries, key) {
  if (!entries.length) {
    return 0;
  }

  return round(entries.reduce((sum, entry) => sum + Number(entry[key] || 0), 0) / entries.length);
}

function buildAchievements(entries) {
  const loggedDays = entries.filter(
    (entry) => entry.caloriesConsumed > 0 || entry.caloriesBurned > 0 || entry.waterIntake > 0
  ).length;
  const hydrationDays = entries.filter((entry) => entry.waterIntake >= 2000).length;
  const goalDays = entries.filter((entry) => entry.goalMet).length;
  const workoutDays = entries.filter((entry) => entry.caloriesBurned > 0).length;

  return [
    {
      id: "consistency",
      label: "Consistency Streak",
      unlocked: loggedDays >= 7,
      description: "Logged any progress for 7 days.",
    },
    {
      id: "hydration",
      label: "Hydration Hero",
      unlocked: hydrationDays >= 5,
      description: "Reached 2000ml water on 5 days.",
    },
    {
      id: "goal-crusher",
      label: "Goal Crusher",
      unlocked: goalDays >= 10,
      description: "Met your calorie goal on 10 days.",
    },
    {
      id: "workout-warrior",
      label: "Workout Warrior",
      unlocked: workoutDays >= 12,
      description: "Logged exercise on 12 days.",
    },
  ];
}

async function buildProgressStats(userId) {
  const [lastSevenDays, lastThirtyDays, allProgressLogs] = await Promise.all([
    getProgressWindow(userId, 7),
    getProgressWindow(userId, 30),
    DailyProgress.find({ userId }).sort({ date: 1 }).lean(),
  ]);

  return {
    weeklyAverage: {
      caloriesConsumed: calculateAverage(lastSevenDays, "caloriesConsumed"),
      caloriesBurned: calculateAverage(lastSevenDays, "caloriesBurned"),
      protein: calculateAverage(lastSevenDays, "protein"),
      carbs: calculateAverage(lastSevenDays, "carbs"),
      fat: calculateAverage(lastSevenDays, "fat"),
      waterIntake: calculateAverage(lastSevenDays, "waterIntake"),
    },
    monthlyAverage: {
      caloriesConsumed: calculateAverage(lastThirtyDays, "caloriesConsumed"),
      caloriesBurned: calculateAverage(lastThirtyDays, "caloriesBurned"),
      protein: calculateAverage(lastThirtyDays, "protein"),
      carbs: calculateAverage(lastThirtyDays, "carbs"),
      fat: calculateAverage(lastThirtyDays, "fat"),
      waterIntake: calculateAverage(lastThirtyDays, "waterIntake"),
    },
    streaks: {
      current: calculateCurrentStreak(allProgressLogs),
      longest: calculateLongestStreak(allProgressLogs),
    },
    achievements: buildAchievements(lastThirtyDays),
  };
}

module.exports = {
  buildProgressStats,
  getProgressWindow,
  syncDailyProgress,
};
