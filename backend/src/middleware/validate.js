const { validationResult } = require("express-validator");

const { AppError } = require("../utils/response");

function sanitizeValue(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }

  if (value && typeof value === "object") {
    return Object.entries(value).reduce((result, [key, currentValue]) => {
      if (key.startsWith("$") || key.includes(".")) {
        return result;
      }

      result[key] = sanitizeValue(currentValue);
      return result;
    }, {});
  }

  return typeof value === "string" ? value.trim() : value;
}

function sanitizeRequest(req, _res, next) {
  req.body = sanitizeValue(req.body);
  req.query = sanitizeValue(req.query);
  req.params = sanitizeValue(req.params);
  next();
}

function validate(req, _res, next) {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return next(new AppError("Validation failed.", 422, errors.array()));
  }

  return next();
}

module.exports = {
  sanitizeRequest,
  validate,
};
