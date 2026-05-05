const express = require("express");
const rateLimit = require("express-rate-limit");
const { body } = require("express-validator");

const authController = require("../controllers/authController");
const { protect } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { AppError } = require("../utils/response");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler(_req, _res, next) {
    next(new AppError("Too many authentication attempts. Please try again later.", 429));
  },
});

const genderValues = ["male", "female"];
const activityValues = ["sedentary", "light", "moderate", "active", "veryActive"];
const goalValues = ["lose", "maintain", "gain"];

router.post(
  "/register",
  authLimiter,
  [
    body("name").trim().isLength({ min: 2, max: 80 }),
    body("email").isEmail().normalizeEmail(),
    body("password").isLength({ min: 8 }),
    body("age").isInt({ min: 10, max: 100 }),
    body("weight").isFloat({ min: 20, max: 350 }),
    body("height").isFloat({ min: 100, max: 260 }),
    body("gender").isIn(genderValues),
    body("activityLevel").isIn(activityValues),
    body("goal").isIn(goalValues),
    body("avatarId").optional().isString().isLength({ min: 2, max: 40 }),
    validate,
  ],
  authController.register
);

router.post(
  "/login",
  authLimiter,
  [body("email").isEmail().normalizeEmail(), body("password").notEmpty(), validate],
  authController.login
);

router.post(
  "/refresh",
  authLimiter,
  [body("refreshToken").notEmpty(), validate],
  authController.refresh
);

router.post(
  "/logout",
  protect,
  [body("refreshToken").notEmpty(), validate],
  authController.logout
);

router.get("/me", protect, authController.getMe);

router.put(
  "/me",
  protect,
  [
    body("name").optional().trim().isLength({ min: 2, max: 80 }),
    body("age").optional().isInt({ min: 10, max: 100 }),
    body("weight").optional().isFloat({ min: 20, max: 350 }),
    body("height").optional().isFloat({ min: 100, max: 260 }),
    body("gender").optional().isIn(genderValues),
    body("activityLevel").optional().isIn(activityValues),
    body("goal").optional().isIn(goalValues),
    body("avatarId").optional().isString().isLength({ min: 2, max: 40 }),
    validate,
  ],
  authController.updateMe
);

module.exports = router;
