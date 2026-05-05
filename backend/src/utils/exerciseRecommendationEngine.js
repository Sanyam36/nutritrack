const { shiftDate } = require("./date");
const { DIFFICULTY_LEVELS, EXERCISE_CATALOG } = require("./exerciseCatalog");

const GOAL_ALIASES = {
  lose: "fat_loss",
  fat_loss: "fat_loss",
  fatloss: "fat_loss",
  gain: "muscle_gain",
  muscle_gain: "muscle_gain",
  musclegain: "muscle_gain",
  maintain: "maintenance",
  maintenance: "maintenance",
};

const ACTIVITY_ALIASES = {
  low: "sedentary",
  sedentary: "sedentary",
  light: "light",
  moderate: "moderate",
  active: "active",
  high: "veryActive",
  veryactive: "veryActive",
  very_active: "veryActive",
};

const DIFFICULTY_SCORE = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};

const FOOD_PATTERNS = {
  sugary: ["cake", "ice cream", "dessert", "chocolate", "cola", "soda", "sweet", "cookie"],
  fried: ["fried", "fries", "burger", "pizza", "pakora", "samosa", "chips"],
  proteinRich: ["egg", "paneer", "chicken", "fish", "tofu", "dal", "lentil", "protein"],
  carbHeavy: ["rice", "naan", "bread", "pasta", "noodle", "paratha", "roti"],
};

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function round(value, digits = 0) {
  return Number(Number(value || 0).toFixed(digits));
}

function formatMinutes(minutes) {
  return `${minutes} min`;
}

function normalizeGoal(goal) {
  return GOAL_ALIASES[String(goal || "").trim().toLowerCase()] || "maintenance";
}

function normalizeActivityLevel(level) {
  return ACTIVITY_ALIASES[String(level || "").trim().toLowerCase()] || "moderate";
}

function normalizeEquipmentAccess(access, inferredPreference = null) {
  const normalized = String(access || inferredPreference || "").trim().toLowerCase();

  if (normalized === "gym") {
    return ["gym"];
  }

  if (normalized === "home") {
    return ["home", "outdoor"];
  }

  if (normalized === "pool") {
    return ["pool"];
  }

  if (normalized === "outdoor") {
    return ["outdoor", "home"];
  }

  return ["home", "gym", "outdoor", "pool"];
}

function mapActivityToTier(activityLevel) {
  const normalized = normalizeActivityLevel(activityLevel);

  if (normalized === "sedentary" || normalized === "light") {
    return "beginner";
  }

  if (normalized === "moderate") {
    return "intermediate";
  }

  return "advanced";
}

function normalizeLoggedCategory(category, exerciseName = "") {
  const value = `${category || ""} ${exerciseName || ""}`.toLowerCase();

  if (value.includes("yoga") || value.includes("mobility") || value.includes("stretch")) {
    return "yoga";
  }

  if (value.includes("hiit") || value.includes("burpee") || value.includes("mountain")) {
    return "hiit";
  }

  if (value.includes("run") || value.includes("walk") || value.includes("cycle") || value.includes("swim")) {
    return "cardio";
  }

  if (value.includes("home") || value.includes("bodyweight") || value.includes("plank")) {
    return "home";
  }

  return "strength";
}

function estimateCaloriesBurned(met, weightKg, minutes) {
  const safeWeight = clamp(Number(weightKg) || 70, 35, 250);
  const safeMinutes = clamp(Number(minutes) || 0, 1, 180);
  return round((met * 3.5 * safeWeight * safeMinutes) / 200, 0);
}

function countTop(items, limit = 3) {
  const counts = items.reduce((accumulator, item) => {
    if (!item) {
      return accumulator;
    }

    accumulator[item] = (accumulator[item] || 0) + 1;
    return accumulator;
  }, {});

  return Object.entries(counts)
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([item]) => item);
}

function inferEquipmentPreference(exerciseNames = []) {
  const source = exerciseNames.join(" ").toLowerCase();

  if (
    source.includes("barbell") ||
    source.includes("dumbbell") ||
    source.includes("machine") ||
    source.includes("bench")
  ) {
    return "gym";
  }

  if (source.includes("swim")) {
    return "pool";
  }

  if (source.includes("run") || source.includes("walk") || source.includes("cycling")) {
    return "outdoor";
  }

  return "home";
}

function buildBehaviorProfile(recentExerciseLogs = [], today = null) {
  const allExercises = recentExerciseLogs
    .flatMap((log) =>
      (log.exercises || []).map((exercise) => ({
        date: log.date,
        name: exercise.name,
        duration: Number(exercise.duration) || 0,
        caloriesBurned: Number(exercise.caloriesBurned) || 0,
        category: normalizeLoggedCategory(exercise.category, exercise.name),
      }))
    )
    .sort((left, right) => right.date.localeCompare(left.date));

  const todayDate = today || (recentExerciseLogs[0] && recentExerciseLogs[0].date) || null;
  const last7Start = todayDate ? shiftDate(todayDate, -6) : null;
  const last21Start = todayDate ? shiftDate(todayDate, -20) : null;

  const workoutDaysLast7 = new Set(
    recentExerciseLogs.filter((log) => !last7Start || log.date >= last7Start).map((log) => log.date)
  ).size;
  const workoutDaysLast21 = new Set(
    recentExerciseLogs.filter((log) => !last21Start || log.date >= last21Start).map((log) => log.date)
  ).size;

  const averageDuration =
    allExercises.length > 0
      ? round(
          allExercises.reduce((sum, exercise) => sum + exercise.duration, 0) / allExercises.length,
          0
        )
      : 0;
  const averageCaloriesBurned =
    allExercises.length > 0
      ? round(
          allExercises.reduce((sum, exercise) => sum + exercise.caloriesBurned, 0) / allExercises.length,
          0
        )
      : 0;

  const recoveryNeed = workoutDaysLast7 >= 6 ? "high" : workoutDaysLast7 >= 4 ? "moderate" : "low";
  const trainingReadiness =
    workoutDaysLast7 === 0 ? "moderate" : recoveryNeed === "high" ? "moderate" : "high";

  return {
    workoutDaysLast7,
    workoutDaysLast21,
    averageDuration,
    averageCaloriesBurned,
    preferredCategories: countTop(allExercises.map((exercise) => exercise.category)),
    favoriteExercises: countTop(allExercises.map((exercise) => exercise.name)),
    recentCategories: [...new Set(allExercises.slice(0, 5).map((exercise) => exercise.category))],
    inferredEquipmentPreference: inferEquipmentPreference(
      allExercises.slice(0, 8).map((exercise) => exercise.name)
    ),
    consistencyScore: round((workoutDaysLast21 / 21) * 100, 0),
    recoveryNeed,
    trainingReadiness,
  };
}

function normalizeFoodNames(foodsConsumedToday = []) {
  return foodsConsumedToday
    .map((food) => {
      if (typeof food === "string") {
        return food.trim();
      }

      if (food && typeof food === "object") {
        return String(food.name || food.foodItem || "").trim();
      }

      return "";
    })
    .filter(Boolean);
}

function detectFoodPatterns(foodNames = []) {
  const source = foodNames.join(" ").toLowerCase();

  return Object.entries(FOOD_PATTERNS).reduce((result, [label, keywords]) => {
    result[label] = keywords.some((keyword) => source.includes(keyword));
    return result;
  }, {});
}

function buildFoodSignals({
  foodsConsumedToday = [],
  caloriesConsumed = 0,
  calorieGoal = 0,
  caloriesBurnedToday = 0,
  protein = 0,
  carbs = 0,
  fat = 0,
  weightKg = 70,
  goal = "maintenance",
}) {
  const normalizedFoodNames = normalizeFoodNames(foodsConsumedToday);
  const remainingCalories = round((Number(calorieGoal) || 0) - (Number(caloriesConsumed) || 0), 0);
  const surplus = Math.max(0, -remainingCalories);
  const deficit = Math.max(0, remainingCalories);
  const proteinTarget =
    goal === "muscle_gain" ? round(weightKg * 1.8, 0) : goal === "fat_loss" ? round(weightKg * 1.6, 0) : round(weightKg * 1.4, 0);

  return {
    caloriesConsumed: round(caloriesConsumed, 0),
    calorieGoal: round(calorieGoal, 0),
    caloriesBurnedToday: round(caloriesBurnedToday, 0),
    netCalories: round((Number(caloriesConsumed) || 0) - (Number(caloriesBurnedToday) || 0), 0),
    remainingCalories,
    surplus,
    deficit,
    protein: round(protein, 1),
    carbs: round(carbs, 1),
    fat: round(fat, 1),
    proteinTarget,
    proteinStatus:
      protein >= proteinTarget * 0.9 ? "on_track" : protein >= proteinTarget * 0.65 ? "needs_support" : "low",
    foodNames: normalizedFoodNames,
    foodPatterns: detectFoodPatterns(normalizedFoodNames),
  };
}

function determineObjective(goal, signals, behaviorProfile) {
  if (behaviorProfile.recoveryNeed === "high" && signals.surplus < 250) {
    return "recovery";
  }

  if (goal === "fat_loss" && signals.surplus >= 250) {
    return "burn_surplus";
  }

  if (goal === "fat_loss" && signals.deficit >= 450) {
    return "low_intensity_fat_loss";
  }

  if (goal === "muscle_gain" && signals.deficit >= 250) {
    return "strength_preserve";
  }

  if (goal === "muscle_gain") {
    return "hypertrophy";
  }

  if (signals.surplus >= 250) {
    return "balanced_surplus";
  }

  return "balanced";
}

function allocateMinutes(totalMinutes, weights) {
  const safeTotal = clamp(totalMinutes, 10, 60);
  const baseSegments = weights.map((weight) => Math.max(5, Math.round((safeTotal * weight) / 5) * 5));
  const totalAssigned = baseSegments.reduce((sum, minutes) => sum + minutes, 0);
  const delta = safeTotal - totalAssigned;

  baseSegments[baseSegments.length - 1] += delta;
  return baseSegments;
}

function buildSegments(totalMinutes, objective) {
  const templateByObjective = {
    burn_surplus: [
      { categories: ["cardio"], weights: 0.45, intent: "burn", tags: ["high_burn", "steady_state"] },
      { categories: ["hiit"], weights: 0.35, intent: "burn", tags: ["high_burn"] },
      { categories: ["cardio", "yoga"], weights: 0.2, intent: "recover", tags: ["digestion", "low_impact"] },
    ],
    low_intensity_fat_loss: [
      { categories: ["cardio"], weights: 0.45, intent: "burn", tags: ["low_impact", "steady_state"] },
      { categories: ["strength", "home"], weights: 0.3, intent: "support", tags: ["compound", "bodyweight"] },
      { categories: ["yoga"], weights: 0.25, intent: "recover", tags: ["recovery", "mobility"] },
    ],
    hypertrophy: [
      { categories: ["strength"], weights: 0.5, intent: "hypertrophy", tags: ["compound", "hypertrophy"] },
      { categories: ["strength", "home"], weights: 0.3, intent: "hypertrophy", tags: ["upper_body", "lower_body"] },
      { categories: ["cardio", "yoga"], weights: 0.2, intent: "recover", tags: ["low_impact", "mobility"] },
    ],
    strength_preserve: [
      { categories: ["strength", "home"], weights: 0.45, intent: "support", tags: ["compound", "bodyweight"] },
      { categories: ["yoga"], weights: 0.3, intent: "recover", tags: ["recovery", "mobility"] },
      { categories: ["cardio"], weights: 0.25, intent: "recover", tags: ["low_impact"] },
    ],
    balanced_surplus: [
      { categories: ["cardio"], weights: 0.4, intent: "burn", tags: ["steady_state", "high_burn"] },
      { categories: ["strength", "home"], weights: 0.35, intent: "support", tags: ["compound"] },
      { categories: ["yoga"], weights: 0.25, intent: "recover", tags: ["mobility", "recovery"] },
    ],
    recovery: [
      { categories: ["yoga"], weights: 0.45, intent: "recover", tags: ["mobility", "recovery"] },
      { categories: ["cardio"], weights: 0.35, intent: "recover", tags: ["low_impact", "digestion"] },
      { categories: ["home", "strength"], weights: 0.2, intent: "support", tags: ["activation"] },
    ],
    balanced: [
      { categories: ["strength", "home"], weights: 0.35, intent: "support", tags: ["compound", "bodyweight"] },
      { categories: ["cardio"], weights: 0.35, intent: "burn", tags: ["steady_state"] },
      { categories: ["yoga", "hiit"], weights: 0.3, intent: "balance", tags: ["mobility", "conditioning"] },
    ],
  };

  const template = templateByObjective[objective] || templateByObjective.balanced;
  const activeTemplate = totalMinutes <= 15 ? template.slice(0, 2) : template;
  const minutes = allocateMinutes(totalMinutes, activeTemplate.map((segment) => segment.weights));

  return activeTemplate.map((segment, index) => ({
    ...segment,
    durationMinutes: minutes[index],
  }));
}

function scoreExercise(exercise, segment, context) {
  const { goal, targetDifficulty, allowedAccess, behaviorProfile, signals } = context;

  if (!exercise.access.some((value) => allowedAccess.includes(value))) {
    return Number.NEGATIVE_INFINITY;
  }

  let score = 0;

  if (segment.categories.includes(exercise.category)) {
    score += 28;
  }

  if (exercise.compatibleGoals.includes(goal)) {
    score += 16;
  }

  const difficultyGap = Math.abs(
    DIFFICULTY_SCORE[exercise.baseDifficulty] - DIFFICULTY_SCORE[targetDifficulty]
  );
  score += difficultyGap === 0 ? 14 : difficultyGap === 1 ? 8 : -10;

  if (behaviorProfile.preferredCategories.includes(exercise.category)) {
    score += 8;
  }

  if (behaviorProfile.favoriteExercises.includes(exercise.name)) {
    score += 4;
  }

  if (behaviorProfile.recentCategories.includes(exercise.category) && segment.intent === "recover") {
    score -= 4;
  }

  if (segment.tags.some((tag) => exercise.tags.includes(tag))) {
    score += 10;
  }

  if (signals.foodPatterns.sugary && (exercise.category === "cardio" || exercise.category === "hiit")) {
    score += 6;
  }

  if (signals.foodPatterns.fried && exercise.tags.includes("digestion")) {
    score += 8;
  }

  if (goal === "muscle_gain" && signals.proteinStatus !== "on_track" && exercise.category === "strength") {
    score += 6;
  }

  if (context.objective === "recovery" && (exercise.category === "yoga" || exercise.tags.includes("recovery"))) {
    score += 10;
  }

  return score;
}

function buildRecommendationReason(exercise, segment, context) {
  if (context.objective === "burn_surplus") {
    return `${exercise.name} helps offset today's calorie surplus without losing training momentum.`;
  }

  if (context.goal === "muscle_gain" && exercise.category === "strength") {
    return `${exercise.name} supports hypertrophy and keeps your training aligned with muscle gain.`;
  }

  if (segment.intent === "recover") {
    return `${exercise.name} keeps you active while giving joints and recovery capacity some breathing room.`;
  }

  return `${exercise.name} matches your ${context.goal.replace("_", " ")} goal and current activity profile.`;
}

function pickExerciseForSegment(segment, context, usedExerciseIds) {
  const candidates = EXERCISE_CATALOG.map((exercise) => ({
    exercise,
    score: scoreExercise(exercise, segment, context),
  }))
    .filter((candidate) => Number.isFinite(candidate.score))
    .sort((left, right) => right.score - left.score);

  const selectedCandidate =
    candidates.find((candidate) => !usedExerciseIds.has(candidate.exercise.id)) || candidates[0];

  if (!selectedCandidate) {
    return null;
  }

  usedExerciseIds.add(selectedCandidate.exercise.id);
  return selectedCandidate.exercise;
}

function buildPlanItem(exercise, segment, context) {
  const estimatedCaloriesBurned = estimateCaloriesBurned(
    exercise.met,
    context.weightKg,
    segment.durationMinutes
  );

  return {
    exercise: exercise.name,
    category: exercise.category,
    duration: formatMinutes(segment.durationMinutes),
    durationMinutes: segment.durationMinutes,
    estimatedCaloriesBurned,
    calories_burn: estimatedCaloriesBurned,
    difficulty: exercise.baseDifficulty,
    targetMuscleGroups: exercise.muscleGroups,
    equipment: exercise.equipment,
    whyRecommended: buildRecommendationReason(exercise, segment, context),
  };
}

function buildWorkoutPlan(totalMinutes, context) {
  const segments = buildSegments(totalMinutes, context.objective);
  const usedExerciseIds = new Set();
  const exercises = segments
    .map((segment) => {
      const selected = pickExerciseForSegment(segment, context, usedExerciseIds);
      return selected ? buildPlanItem(selected, segment, context) : null;
    })
    .filter(Boolean);

  const estimatedTotalCaloriesBurned = exercises.reduce(
    (sum, exercise) => sum + exercise.estimatedCaloriesBurned,
    0
  );

  return {
    totalDuration: formatMinutes(totalMinutes),
    totalDurationMinutes: totalMinutes,
    estimatedTotalCaloriesBurned,
    comboSuggestion: exercises.map((exercise) => `${exercise.duration} ${exercise.exercise}`).join(" + "),
    exercises,
  };
}

function buildWeeklyPlanner(context) {
  const templates = {
    fat_loss: [
      ["Cardio + HIIT", "Push harder on calorie burn today.", "moderate"],
      ["Lower Body Strength", "Preserve lean muscle while cutting.", "moderate"],
      ["Recovery Yoga", "Keep stress low and mobility high.", "easy"],
      ["Intervals + Core", "Short, sharp conditioning session.", "hard"],
      ["Upper Body Circuit", "Efficient full-body calorie burn.", "moderate"],
      ["Long Walk / Cycling", "Low-impact movement for extra expenditure.", "easy"],
      ["Rest + Mobility", "Recovery supports consistency.", "easy"],
    ],
    muscle_gain: [
      ["Upper Body Push", "Build pressing volume and chest strength.", "moderate"],
      ["Lower Body Hypertrophy", "Prioritize quads, glutes, and hamstrings.", "hard"],
      ["Recovery + Core", "Recover without losing rhythm.", "easy"],
      ["Upper Body Pull", "Back and biceps hypertrophy focus.", "moderate"],
      ["Full Body Strength", "Compound lifts for overload.", "hard"],
      ["Low-Intensity Cardio", "Heart health and recovery support.", "easy"],
      ["Rest + Mobility", "Grow on recovery days too.", "easy"],
    ],
    maintenance: [
      ["Strength + Cardio Mix", "Balanced training to maintain performance.", "moderate"],
      ["Mobility + Core", "Keep joints fresh and posture strong.", "easy"],
      ["Conditioning Session", "Raise work capacity without burnout.", "moderate"],
      ["Upper / Lower Split", "Balanced strength development.", "moderate"],
      ["Yoga + Walk", "Active recovery keeps consistency easy.", "easy"],
      ["Full Body Circuit", "Efficient all-round session.", "moderate"],
      ["Rest Day", "Recharge for next week.", "easy"],
    ],
  };

  const baseTemplate = templates[context.goal] || templates.maintenance;
  const durationBase = context.goal === "muscle_gain" ? 35 : 30;

  return baseTemplate.map(([focus, note, intensity], index) => ({
    date: shiftDate(context.date, index),
    focus,
    suggestedDuration: formatMinutes(index === 6 ? 20 : durationBase),
    intensity:
      context.behaviorProfile.recoveryNeed === "high" && index <= 1 && intensity === "hard"
        ? "moderate"
        : intensity,
    note,
  }));
}

function buildRestDaySuggestion(context) {
  const recommended =
    context.behaviorProfile.recoveryNeed === "high" || context.signals.deficit >= 500;

  return {
    recommended,
    title: recommended ? "Recovery day recommended" : "Light recovery option",
    message: recommended
      ? "Recent activity and calorie balance suggest a lighter day will improve recovery."
      : "A light recovery block can keep you fresh between harder sessions.",
    activities: [
      { name: "Mobility Flow", duration: "10 min" },
      { name: "Brisk Walk", duration: "15 min" },
      { name: "Breathing + Stretch", duration: "5 min" },
    ],
  };
}

function buildAdaptiveInsights(context) {
  return {
    trainingReadiness: context.behaviorProfile.trainingReadiness,
    recoveryNeed: context.behaviorProfile.recoveryNeed,
    consistencyScore: context.behaviorProfile.consistencyScore,
    preferredCategories: context.behaviorProfile.preferredCategories,
    favoriteExercises: context.behaviorProfile.favoriteExercises,
    suggestedDifficulty: context.targetDifficulty,
    coachingMessage:
      context.behaviorProfile.consistencyScore >= 50
        ? "Your recent consistency is strong, so the plan keeps momentum while avoiding repetition."
        : "The plan starts accessible and habit-friendly so you can build consistency again.",
  };
}

function buildPrimaryMessage(context, primaryPlan, restDaySuggestion) {
  if (context.objective === "burn_surplus") {
    return `You're about ${context.signals.surplus} kcal over target today. ${primaryPlan.comboSuggestion} can help balance the day in a practical way.`;
  }

  if (context.goal === "muscle_gain") {
    return `This plan leans into strength work so today's calories support muscle gain instead of random fatigue.`;
  }

  if (restDaySuggestion.recommended) {
    return "Recovery is part of the plan today. A lighter session will help you stay consistent through the week.";
  }

  return `This workout matches your ${context.goal.replace("_", " ")} goal and current calorie balance.`;
}

function buildCoachNotes(context, primaryPlan) {
  const notes = [];

  if (context.signals.proteinStatus !== "on_track") {
    notes.push(`Protein is a little low for today. Pair this workout with a protein-rich meal to support recovery.`);
  }

  if (context.signals.foodPatterns.fried || context.signals.foodPatterns.sugary) {
    notes.push("A short walk after heavier meals can help digestion and keep energy steadier.");
  }

  notes.push(
    `Today's main session is ${primaryPlan.totalDuration} with about ${primaryPlan.estimatedTotalCaloriesBurned} kcal burn.`
  );

  if (context.behaviorProfile.favoriteExercises.length > 0) {
    notes.push(
      `I kept some continuity with your recent training style: ${context.behaviorProfile.favoriteExercises.join(", ")}.`
    );
  }

  return notes.slice(0, 3);
}

function recommendExercisePlan(input = {}) {
  const goal = normalizeGoal(input.goal);
  const activityLevel = normalizeActivityLevel(input.activityLevel);
  const behaviorProfile = buildBehaviorProfile(input.recentExerciseLogs, input.date);
  const allowedAccess = normalizeEquipmentAccess(input.equipmentAccess, behaviorProfile.inferredEquipmentPreference);
  const targetDifficulty = DIFFICULTY_LEVELS[
    clamp(
      DIFFICULTY_SCORE[mapActivityToTier(activityLevel)] -
        (behaviorProfile.recoveryNeed === "high" ? 1 : 0),
      1,
      3
    ) - 1
  ];
  const weightKg = clamp(Number(input.weight) || 70, 35, 250);
  const signals = buildFoodSignals({
    foodsConsumedToday: input.foodsConsumedToday,
    caloriesConsumed: input.caloriesConsumed,
    calorieGoal: input.calorieGoal,
    caloriesBurnedToday: input.caloriesBurnedToday,
    protein: input.protein,
    carbs: input.carbs,
    fat: input.fat,
    weightKg,
    goal,
  });

  const context = {
    date: input.date,
    goal,
    activityLevel,
    targetDifficulty,
    allowedAccess,
    behaviorProfile,
    signals,
    weightKg,
    heightCm: Number(input.height) || 170,
    objective: determineObjective(goal, signals, behaviorProfile),
  };

  const primaryDurationMinutes = clamp(Number(input.availableMinutes) || 30, 10, 60);
  const primaryPlan = buildWorkoutPlan(primaryDurationMinutes, context);
  const quickWorkout = buildWorkoutPlan(10, context);
  const fullWorkout = buildWorkoutPlan(30, context);
  const restDaySuggestion = buildRestDaySuggestion(context);

  return {
    goal,
    calorieContext: {
      caloriesConsumed: signals.caloriesConsumed,
      calorieGoal: signals.calorieGoal,
      caloriesBurnedToday: signals.caloriesBurnedToday,
      netCalories: signals.netCalories,
      remainingCalories: signals.remainingCalories,
      surplus: signals.surplus,
      deficit: signals.deficit,
      protein: signals.protein,
      carbs: signals.carbs,
      fat: signals.fat,
    },
    userProfile: {
      weight: weightKg,
      height: Number(input.height) || 170,
      activityLevel,
      fitnessTier: targetDifficulty,
      availableMinutes: primaryDurationMinutes,
      equipmentAccess: allowedAccess,
    },
    foodsConsumedToday: signals.foodNames,
    plan: primaryPlan.exercises,
    quickWorkout,
    fullWorkout,
    weeklyPlanner: buildWeeklyPlanner(context),
    restDaySuggestion,
    adaptiveInsights: buildAdaptiveInsights(context),
    message: buildPrimaryMessage(context, primaryPlan, restDaySuggestion),
    coachNotes: buildCoachNotes(context, primaryPlan),
  };
}

module.exports = {
  recommendExercisePlan,
};
