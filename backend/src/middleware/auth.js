const User = require("../models/User");
const asyncHandler = require("./asyncHandler");
const { AppError } = require("../utils/response");
const { verifyAccessToken } = require("../utils/tokens");

const protect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new AppError("Authentication required.", 401);
  }

  let payload;

  try {
    payload = verifyAccessToken(token);
  } catch (_error) {
    throw new AppError("Access token is invalid or expired.", 401);
  }

  const user = await User.findById(payload.sub);

  if (!user) {
    throw new AppError("User attached to this token no longer exists.", 401);
  }

  req.user = user;
  next();
});

module.exports = {
  protect,
};
