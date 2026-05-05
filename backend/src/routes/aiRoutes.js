const express = require("express");
const rateLimit = require("express-rate-limit");
const { body } = require("express-validator");

const aiController = require("../controllers/aiController");
const { protect } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { AppError } = require("../utils/response");

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: Number(process.env.AI_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.AI_RATE_LIMIT_MAX) || 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler(_req, _res, next) {
    next(new AppError("Too many AI requests. Please try again shortly.", 429));
  },
});

router.post(
  "/messages",
  protect,
  aiLimiter,
  [
    body("messages").isArray({ min: 1, max: 12 }),
    body("maxTokens").optional().isInt({ min: 1, max: 2000 }).toInt(),
    validate,
  ],
  aiController.createMessage
);

module.exports = router;
