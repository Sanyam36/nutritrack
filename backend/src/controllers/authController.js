const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const asyncHandler = require("../middleware/asyncHandler");
const { calculateCalorieGoal } = require("../utils/bmr");
const { formatDate } = require("../utils/date");
const { syncDailyProgress } = require("../utils/progress");
const { AppError, sendSuccess } = require("../utils/response");
const {
  hashToken,
  issueTokens,
  revokeRefreshToken,
  verifyRefreshToken,
} = require("../utils/tokens");

function buildTokenMeta(req) {
  return {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

const register = asyncHandler(async (req, res) => {
  const existingUser = await User.findOne({ email: req.body.email.toLowerCase() });

  if (existingUser) {
    throw new AppError("An account with this email already exists.", 409);
  }

  const user = await User.create({
    ...req.body,
    email: req.body.email.toLowerCase(),
    calorieGoal: calculateCalorieGoal(req.body),
  });

  const tokens = await issueTokens(user, buildTokenMeta(req));
  await syncDailyProgress(user._id, formatDate());

  return sendSuccess(
    res,
    { user: user.toSafeObject(), tokens },
    "Registration successful.",
    201
  );
});

const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select("+password");

  if (!user || !(await user.comparePassword(req.body.password))) {
    throw new AppError("Email or password is incorrect.", 401);
  }

  const tokens = await issueTokens(user, buildTokenMeta(req));

  return sendSuccess(res, { user: user.toSafeObject(), tokens }, "Login successful.");
});

const logout = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  const decoded = verifyRefreshToken(refreshToken);

  if (decoded.sub !== req.user.id) {
    throw new AppError("Refresh token does not belong to the current user.", 403);
  }

  await revokeRefreshToken(refreshToken);

  return sendSuccess(res, null, "Logout successful.");
});

const refresh = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (_error) {
    throw new AppError("Refresh token is invalid or expired.", 401);
  }

  const storedToken = await RefreshToken.findOne({
    userId: decoded.sub,
    tokenId: decoded.jti,
    tokenHash: hashToken(refreshToken),
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!storedToken) {
    throw new AppError("Refresh token is no longer valid.", 401);
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError("User for this refresh token no longer exists.", 401);
  }

  storedToken.revokedAt = new Date();
  await storedToken.save();

  const tokens = await issueTokens(user, buildTokenMeta(req));

  return sendSuccess(res, { user: user.toSafeObject(), tokens }, "Access token refreshed.");
});

const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: req.user.toSafeObject() }, "Profile fetched successfully.");
});

const updateMe = asyncHandler(async (req, res) => {
  const allowedUpdates = [
    "name",
    "age",
    "weight",
    "height",
    "gender",
    "activityLevel",
    "goal",
    "avatarId",
  ];

  allowedUpdates.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(req.body, field)) {
      req.user[field] = req.body[field];
    }
  });

  req.user.calorieGoal = calculateCalorieGoal(req.user);
  await req.user.save();
  await syncDailyProgress(req.user._id, formatDate());

  return sendSuccess(res, { user: req.user.toSafeObject() }, "Profile updated successfully.");
});

module.exports = {
  getMe,
  login,
  logout,
  refresh,
  register,
  updateMe,
};
