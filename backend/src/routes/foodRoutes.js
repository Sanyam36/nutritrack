const express = require("express");
const { body, param, query } = require("express-validator");

const foodController = require("../controllers/foodController");
const foodReferenceController = require("../controllers/foodReferenceController");
const recipeController = require("../controllers/recipeController");
const { protect } = require("../middleware/auth");
const { uploadFoodPhoto } = require("../middleware/upload");
const { validate } = require("../middleware/validate");

const router = express.Router();

router.use(protect);

router.get(
  "/",
  [
    query("search").optional().isString().isLength({ max: 80 }),
    query("category").optional().isString().isLength({ max: 40 }),
    validate,
  ],
  foodController.getFoods
);

router.post(
  "/",
  uploadFoodPhoto.single("photo"),
  [
    body("name").trim().isLength({ min: 2, max: 80 }),
    body("emoji").optional().isString().isLength({ max: 10 }),
    body("category").trim().isLength({ min: 2, max: 40 }),
    body("calories").isFloat({ min: 0 }),
    body("protein").isFloat({ min: 0 }),
    body("carbs").isFloat({ min: 0 }),
    body("fat").isFloat({ min: 0 }),
    body("servingSize").isFloat({ min: 1 }),
    body("servingUnit").trim().isLength({ min: 1, max: 20 }),
    validate,
  ],
  foodController.createFood
);

router.post(
  "/import-recipe",
  [
    body("url")
      .trim()
      .isLength({ min: 10, max: 2000 })
      .isURL({ protocols: ["http", "https"], require_protocol: true }),
    body("servings").optional().isInt({ min: 1, max: 24 }).toInt(),
    validate,
  ],
  recipeController.importRecipe
);

router.get(
  "/reference",
  [
    query("search").optional().isString().isLength({ max: 80 }),
    query("category").optional().isString().isLength({ max: 80 }),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    validate,
  ],
  foodReferenceController.getReferenceFoods
);

router.get(
  "/reference/database",
  foodReferenceController.getReferenceDatabaseSummary
);

router.get("/reference/categories", foodReferenceController.getReferenceCategories);

router.get(
  "/reference/:id",
  [param("id").isMongoId(), validate],
  foodReferenceController.getReferenceFoodById
);

router.get("/:id", [param("id").isMongoId(), validate], foodController.getFoodById);

router.put(
  "/:id",
  uploadFoodPhoto.single("photo"),
  [
    param("id").isMongoId(),
    body("name").optional().trim().isLength({ min: 2, max: 80 }),
    body("emoji").optional().isString().isLength({ max: 10 }),
    body("category").optional().trim().isLength({ min: 2, max: 40 }),
    body("calories").optional().isFloat({ min: 0 }),
    body("protein").optional().isFloat({ min: 0 }),
    body("carbs").optional().isFloat({ min: 0 }),
    body("fat").optional().isFloat({ min: 0 }),
    body("servingSize").optional().isFloat({ min: 1 }),
    body("servingUnit").optional().trim().isLength({ min: 1, max: 20 }),
    validate,
  ],
  foodController.updateFood
);

router.delete("/:id", [param("id").isMongoId(), validate], foodController.deleteFood);

module.exports = router;
