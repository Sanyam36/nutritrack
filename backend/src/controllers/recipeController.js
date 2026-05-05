const asyncHandler = require("../middleware/asyncHandler");
const { sendSuccess } = require("../utils/response");
const { importRecipeFromWebsite } = require("../utils/recipeImporter");

const importRecipe = asyncHandler(async (req, res) => {
  const result = await importRecipeFromWebsite({
    url: req.body.url,
    userId: req.user?._id || null,
    servingsOverride: req.body.servings,
  });

  return sendSuccess(
    res,
    result,
    "Recipe imported and converted into per-serving nutrition successfully."
  );
});

module.exports = {
  importRecipe,
};
