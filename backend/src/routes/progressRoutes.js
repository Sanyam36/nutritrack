const express = require("express");
const { body, query } = require("express-validator");

const progressController = require("../controllers/progressController");
const { protect } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();

router.use(protect);

router.get(
  "/",
  [query("days").optional().isInt({ min: 1, max: 365 }), validate],
  progressController.getHistory
);
router.get("/today", progressController.getTodaySummary);
router.get("/stats", progressController.getStats);
router.put(
  "/water",
  [
    body("date").optional().matches(/^\d{4}-\d{2}-\d{2}$/),
    body("waterIntake").isInt({ min: 0, max: 20000 }),
    validate,
  ],
  progressController.updateWater
);

module.exports = router;
