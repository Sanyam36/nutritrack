const mongoose = require("mongoose");

const exerciseItemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    duration: {
      type: Number,
      required: true,
      min: 1,
    },
    caloriesBurned: {
      type: Number,
      required: true,
      min: 0,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const exerciseLogSchema = new mongoose.Schema(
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
    exercises: {
      type: [exerciseItemSchema],
      default: [],
    },
    totalCaloriesBurned: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

exerciseLogSchema.pre("validate", function calculateBurned(next) {
  this.totalCaloriesBurned = this.exercises.reduce(
    (sum, exercise) => sum + Number(exercise.caloriesBurned || 0),
    0
  );
  next();
});

module.exports = mongoose.model("ExerciseLog", exerciseLogSchema);
