const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const RefreshToken = require("../models/RefreshToken");
const { AppError } = require("./response");

function signAccessToken(userId) {
  return jwt.sign(
    { sub: userId.toString(), type: "access" },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m" }
  );
}

function signRefreshToken(userId, tokenId) {
  return jwt.sign(
    { sub: userId.toString(), jti: tokenId, type: "refresh" },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || "7d" }
  );
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createRefreshTokenRecord(userId, refreshToken, meta = {}) {
  const decoded = jwt.decode(refreshToken);

  return RefreshToken.create({
    userId,
    tokenId: decoded.jti,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(decoded.exp * 1000),
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

async function issueTokens(user, meta = {}) {
  const tokenId = crypto.randomUUID();
  const accessToken = signAccessToken(user._id);
  const refreshToken = signRefreshToken(user._id, tokenId);

  await createRefreshTokenRecord(user._id, refreshToken, meta);

  return {
    accessToken,
    refreshToken,
  };
}

function verifyAccessToken(token) {
  return jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
}

function verifyRefreshToken(token) {
  return jwt.verify(token, process.env.REFRESH_TOKEN_SECRET);
}

async function revokeRefreshToken(token) {
  const tokenHash = hashToken(token);

  const refreshToken = await RefreshToken.findOne({
    tokenHash,
    revokedAt: null,
  });

  if (!refreshToken) {
    throw new AppError("Refresh token is invalid or already revoked.", 401);
  }

  refreshToken.revokedAt = new Date();
  await refreshToken.save();
}

module.exports = {
  hashToken,
  issueTokens,
  revokeRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
};
