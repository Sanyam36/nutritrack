const FoodItem = require("../models/FoodItem");
const asyncHandler = require("../middleware/asyncHandler");
const { removeStoredFoodPhoto, saveFoodPhoto } = require("../utils/fileStorage");
const { AppError, sendSuccess } = require("../utils/response");

function buildFoodAccessQuery(userId) {
  return {
    $or: [{ isCustom: false }, { createdBy: userId }],
  };
}

const getFoods = asyncHandler(async (req, res) => {
  const query = {
    ...buildFoodAccessQuery(req.user._id),
  };

  if (req.query.search) {
    query.name = { $regex: req.query.search, $options: "i" };
  }

  if (req.query.category) {
    query.category = { $regex: `^${req.query.category}$`, $options: "i" };
  }

  const foods = await FoodItem.find(query).sort({ isCustom: -1, category: 1, name: 1 });

  return sendSuccess(res, { foods }, "Foods fetched successfully.");
});

const getFoodById = asyncHandler(async (req, res) => {
  const food = await FoodItem.findOne({
    _id: req.params.id,
    ...buildFoodAccessQuery(req.user._id),
  });

  if (!food) {
    throw new AppError("Food item not found.", 404);
  }

  return sendSuccess(res, { food }, "Food item fetched successfully.");
});

const createFood = asyncHandler(async (req, res) => {
  const photoUrl = req.file ? await saveFoodPhoto(req.file) : null;

  const food = await FoodItem.create({
    ...req.body,
    isCustom: true,
    createdBy: req.user._id,
    photoUrl,
  });

  return sendSuccess(res, { food }, "Custom food created successfully.", 201);
});

const updateFood = asyncHandler(async (req, res) => {
  const food = await FoodItem.findOne({
    _id: req.params.id,
    isCustom: true,
    createdBy: req.user._id,
  });

  if (!food) {
    throw new AppError("Custom food item not found.", 404);
  }

  const editableFields = [
    "name",
    "emoji",
    "category",
    "calories",
    "protein",
    "carbs",
    "fat",
    "servingSize",
    "servingUnit",
  ];

  editableFields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      food[field] = req.body[field];
    }
  });

  if (req.file) {
    await removeStoredFoodPhoto(food.photoUrl);
    food.photoUrl = await saveFoodPhoto(req.file);
  }

  await food.save();

  return sendSuccess(res, { food }, "Custom food updated successfully.");
});

const deleteFood = asyncHandler(async (req, res) => {
  const food = await FoodItem.findOne({
    _id: req.params.id,
    isCustom: true,
    createdBy: req.user._id,
  });

  if (!food) {
    throw new AppError("Custom food item not found.", 404);
  }

  await removeStoredFoodPhoto(food.photoUrl);
  await food.deleteOne();

  return sendSuccess(res, null, "Custom food deleted successfully.");
});

module.exports = {
  createFood,
  deleteFood,
  getFoodById,
  getFoods,
  updateFood,
};
