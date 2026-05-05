const mongoose = require("mongoose");

const foodReferenceDatasetSchema = new mongoose.Schema(
  {
    datasetKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    source: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    format: {
      type: String,
      required: true,
      trim: true,
      enum: ["csv", "zip"],
    },
    sourceFileName: {
      type: String,
      required: true,
      trim: true,
    },
    sourcePath: {
      type: String,
      required: true,
      trim: true,
    },
    nutritionCompleteness: {
      type: String,
      required: true,
      trim: true,
      enum: ["calories_only", "full_macros"],
      default: "calories_only",
    },
    totalRows: {
      type: Number,
      required: true,
      min: 0,
    },
    importedRows: {
      type: Number,
      required: true,
      min: 0,
    },
    skippedRows: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    categoryCount: {
      type: Number,
      required: true,
      min: 0,
    },
    categories: {
      type: [String],
      default: [],
    },
    unitBreakdown: {
      type: Map,
      of: Number,
      default: {},
    },
    lastImportedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("FoodReferenceDataset", foodReferenceDatasetSchema);
