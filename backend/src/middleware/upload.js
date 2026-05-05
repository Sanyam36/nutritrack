const multer = require("multer");

const { AppError } = require("../utils/response");

const configuredLimit = Number(process.env.MAX_FILE_UPLOAD) || 5 * 1024 * 1024;
const vercelSafeLimit = process.env.VERCEL
  ? Math.min(configuredLimit, 4 * 1024 * 1024)
  : configuredLimit;

const uploadFoodPhoto = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: vercelSafeLimit,
  },
  fileFilter(_req, file, callback) {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new AppError("Only image uploads are allowed.", 400));
    }

    return callback(null, true);
  },
});

module.exports = {
  uploadFoodPhoto,
};
