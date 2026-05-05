const mongoose = require("mongoose");

const foodReferenceItemSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    source: {
      type: String,
      required: true,
      default: "external-calorie-dataset",
      index: true,
      trim: true,
    },
    datasetKey: {
      type: String,
      required: true,
      default: "external-calorie-dataset",
      index: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    emoji: {
      type: String,
      default: "🍽️",
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    rawCategory: {
      type: String,
      required: true,
      trim: true,
    },
    servingSize: {
      type: Number,
      required: true,
      min: 1,
      default: 100,
    },
    servingUnit: {
      type: String,
      required: true,
      trim: true,
      enum: ["g", "ml"],
      default: "g",
    },
    calories: {
      type: Number,
      required: true,
      min: 0,
    },
    kilojoules: {
      type: Number,
      default: null,
      min: 0,
    },
    hasCompleteMacros: {
      type: Boolean,
      default: false,
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

foodReferenceItemSchema.index({ category: 1, name: 1 });

module.exports = mongoose.model("FoodReferenceItem", foodReferenceItemSchema);
