const FoodReferenceItem = require("../models/FoodReferenceItem");
const FoodReferenceDataset = require("../models/FoodReferenceDataset");
const asyncHandler = require("../middleware/asyncHandler");
const { AppError, sendSuccess } = require("../utils/response");
const { estimateReferenceNutrition } = require("../utils/referenceNutrition");

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeReferenceFood(food) {
  const estimatedNutrition = estimateReferenceNutrition(food);

  return {
    id: String(food._id),
    name: food.name,
    emoji: food.emoji,
    category: food.category,
    servingSize: food.servingSize,
    servingUnit: food.servingUnit,
    calories: food.calories,
    kilojoules: food.kilojoules,
    protein: estimatedNutrition.protein,
    carbs: estimatedNutrition.carbs,
    fat: estimatedNutrition.fat,
    hasCompleteMacros: estimatedNutrition.hasCompleteMacros,
    macrosEstimated: estimatedNutrition.macrosEstimated,
    macroSource: estimatedNutrition.macroSource,
    nutritionCompleteness: estimatedNutrition.nutritionCompleteness,
    source: food.source,
    createdAt: food.createdAt,
    updatedAt: food.updatedAt,
  };
}

const getReferenceFoods = asyncHandler(async (req, res) => {
  const query = {};

  if (req.query.search) {
    query.name = {
      $regex: escapeRegex(req.query.search),
      $options: "i",
    };
  }

  if (req.query.category) {
    query.category = {
      $regex: `^${escapeRegex(req.query.category)}$`,
      $options: "i",
    };
  }

  const limit = req.query.limit || 30;

  const [foods, total] = await Promise.all([
    FoodReferenceItem.find(query)
      .sort({ category: 1, name: 1 })
      .limit(limit)
      .lean(),
    FoodReferenceItem.countDocuments(query),
  ]);

  return sendSuccess(
    res,
    {
      foods: foods.map(serializeReferenceFood),
      pagination: {
        total,
        limit,
        returned: foods.length,
      },
    },
    "Reference foods fetched successfully."
  );
});

const getReferenceCategories = asyncHandler(async (_req, res) => {
  const categories = await FoodReferenceItem.aggregate([
    {
      $group: {
        _id: "$category",
        count: { $sum: 1 },
        servingUnits: { $addToSet: "$servingUnit" },
      },
    },
    {
      $project: {
        _id: 0,
        category: "$_id",
        count: 1,
        servingUnits: 1,
      },
    },
    {
      $sort: { category: 1 },
    },
  ]);

  return sendSuccess(
    res,
    { categories },
    "Reference food categories fetched successfully."
  );
});

const getReferenceFoodById = asyncHandler(async (req, res) => {
  const food = await FoodReferenceItem.findById(req.params.id).lean();

  if (!food) {
    throw new AppError("Reference food item not found.", 404);
  }

  return sendSuccess(
    res,
    { food: serializeReferenceFood(food) },
    "Reference food item fetched successfully."
  );
});

const getReferenceDatabaseSummary = asyncHandler(async (_req, res) => {
  const [totalFoods, totalCategories, servingUnits, datasets] = await Promise.all([
    FoodReferenceItem.countDocuments(),
    FoodReferenceItem.distinct("category"),
    FoodReferenceItem.distinct("servingUnit"),
    FoodReferenceDataset.find().sort({ lastImportedAt: -1 }).lean(),
  ]);

  const latestDataset = datasets[0] || null;

  return sendSuccess(
    res,
    {
      database: {
        totalFoods,
        totalCategories: totalCategories.length,
        servingUnits,
        nutritionCompleteness: latestDataset
          ? latestDataset.nutritionCompleteness
          : "calories_only",
        datasets: datasets.map((dataset) => ({
          id: String(dataset._id),
          datasetKey: dataset.datasetKey,
          name: dataset.name,
          description: dataset.description,
          source: dataset.source,
          format: dataset.format,
          sourceFileName: dataset.sourceFileName,
          totalRows: dataset.totalRows,
          importedRows: dataset.importedRows,
          skippedRows: dataset.skippedRows,
          categoryCount: dataset.categoryCount,
          categories: dataset.categories,
          unitBreakdown: dataset.unitBreakdown,
          lastImportedAt: dataset.lastImportedAt,
        })),
      },
    },
    "Reference food database summary fetched successfully."
  );
});

module.exports = {
  getReferenceDatabaseSummary,
  getReferenceCategories,
  getReferenceFoodById,
  getReferenceFoods,
};
