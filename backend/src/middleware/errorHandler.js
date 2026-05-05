const multer = require("multer");

const { AppError } = require("../utils/response");

function normalizeError(error) {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof multer.MulterError) {
    return new AppError(error.message, 400);
  }

  if (error.name === "ValidationError") {
    return new AppError("Database validation failed.", 422, error.errors);
  }

  if (error.name === "CastError") {
    return new AppError("Resource identifier is invalid.", 400);
  }

  if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
    return new AppError("Authentication token is invalid or expired.", 401);
  }

  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0] || "field";
    return new AppError(`${field} must be unique.`, 409);
  }

  return new AppError(error.message || "Internal server error.", error.statusCode || 500);
}

module.exports = function errorHandler(error, _req, res, _next) {
  const normalized = normalizeError(error);

  res.status(normalized.statusCode).json({
    success: false,
    data: normalized.details || null,
    message: normalized.message,
  });
};
