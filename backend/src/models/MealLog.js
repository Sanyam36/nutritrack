const mongoose = require("mongoose");

const mealFoodSchema = new mongoose.Schema(
  {
    foodItem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FoodItem",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.1,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    calories: {
      type: Number,
      required: true,
      min: 0,
    },
    protein: {
      type: Number,
      required: true,
      min: 0,
    },
    carbs: {
      type: Number,
      required: true,
      min: 0,
    },
    fat: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  {
    _id: true,
  }
);

const mealLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    mealType: {
      type: String,
      required: true,
      enum: ["breakfast", "lunch", "dinner", "snacks"],
    },
    foods: {
      type: [mealFoodSchema],
      default: [],
    },
    totalCalories: {
      type: Number,
      default: 0,
    },
    totalProtein: {
      type: Number,
      default: 0,
    },
    totalCarbs: {
      type: Number,
      default: 0,
    },
    totalFat: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

mealLogSchema.index({ userId: 1, date: 1, mealType: 1 }, { unique: true });

mealLogSchema.pre("validate", function calculateTotals(next) {
  this.totalCalories = this.foods.reduce((sum, food) => sum + Number(food.calories || 0), 0);
  this.totalProtein = this.foods.reduce((sum, food) => sum + Number(food.protein || 0), 0);
  this.totalCarbs = this.foods.reduce((sum, food) => sum + Number(food.carbs || 0), 0);
  this.totalFat = this.foods.reduce((sum, food) => sum + Number(food.fat || 0), 0);
  next();
});

module.exports = mongoose.model("MealLog", mealLogSchema);
