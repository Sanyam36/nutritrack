const asyncHandler = require("../middleware/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { buildMealTwins } = require("../utils/mealTwinEngine");

const generateMealTwins = asyncHandler(async (req, res) => {
  const result = buildMealTwins(req.body);
  return sendSuccess(res, result, "Meal twins generated.");
});

module.exports = {
  generateMealTwins,
};
