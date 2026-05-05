const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
};

function calculateBmr({ gender, weight, height, age }) {
  if (!gender || !weight || !height || !age) {
    return 0;
  }

  const base =
    gender === "male"
      ? 10 * Number(weight) + 6.25 * Number(height) - 5 * Number(age) + 5
      : 10 * Number(weight) + 6.25 * Number(height) - 5 * Number(age) - 161;

  return Math.round(base);
}

function calculateCalorieGoal(profile) {
  const bmr = calculateBmr(profile);
  const multiplier = ACTIVITY_MULTIPLIERS[profile.activityLevel] || ACTIVITY_MULTIPLIERS.moderate;
  const tdee = bmr * multiplier;

  const adjustment =
    profile.goal === "lose" ? -500 : profile.goal === "gain" ? 300 : 0;

  return Math.max(1000, Math.round(tdee + adjustment));
}

module.exports = {
  ACTIVITY_MULTIPLIERS,
  calculateBmr,
  calculateCalorieGoal,
};
