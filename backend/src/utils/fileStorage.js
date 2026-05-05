const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const { AppError } = require("./response");

const localUploadDirectory = path.join(
  __dirname,
  "..",
  "..",
  "uploads",
  "foods"
);

function ensureLocalDirectory() {
  fs.mkdirSync(localUploadDirectory, { recursive: true });
}

function getFileExtension(file) {
  return path.extname(file.originalname || "").toLowerCase() || ".jpg";
}

function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      (process.env.CLOUDINARY_UPLOAD_PRESET ||
        (process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET))
  );
}

function buildCloudinaryFolder() {
  return (
    process.env.CLOUDINARY_FOLDER ||
    process.env.CLOUDINARY_UPLOAD_FOLDER ||
    "nutritrack/foods"
  );
}

function buildLocalPhotoUrl(filename) {
  return `/uploads/foods/${filename}`;
}

async function saveLocally(file) {
  ensureLocalDirectory();
  const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${getFileExtension(
    file
  )}`;
  const absolutePath = path.join(localUploadDirectory, filename);
  await fs.promises.writeFile(absolutePath, file.buffer);
  return buildLocalPhotoUrl(filename);
}

function signCloudinaryParams(params, apiSecret) {
  const payload = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${payload}${apiSecret}`)
    .digest("hex");
}

async function uploadToCloudinary(file) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const folder = buildCloudinaryFolder();

  const formData = new FormData();
  formData.append(
    "file",
    new Blob([file.buffer], { type: file.mimetype || "image/jpeg" }),
    file.originalname || `upload${getFileExtension(file)}`
  );
  formData.append("folder", folder);

  if (uploadPreset) {
    formData.append("upload_preset", uploadPreset);
  } else {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ folder, timestamp }, apiSecret);
    formData.append("timestamp", String(timestamp));
    formData.append("api_key", apiKey);
    formData.append("signature", signature);
  }

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload?.secure_url) {
    throw new AppError(
      payload?.error?.message || "Image upload failed on Cloudinary.",
      502
    );
  }

  return payload.secure_url;
}

function isLocalPhotoUrl(photoUrl) {
  return typeof photoUrl === "string" && photoUrl.startsWith("/uploads/");
}

async function deleteLocalPhoto(photoUrl) {
  const relativePath = photoUrl.replace(/^\/+/, "").replace(/\//g, path.sep);
  const absolutePath = path.join(__dirname, "..", "..", relativePath);

  if (fs.existsSync(absolutePath)) {
    await fs.promises.unlink(absolutePath);
  }
}

function extractCloudinaryPublicId(photoUrl) {
  try {
    const parsed = new URL(photoUrl);
    if (!/res\.cloudinary\.com$/i.test(parsed.hostname)) {
      return null;
    }

    const uploadIndex = parsed.pathname.indexOf("/upload/");
    if (uploadIndex === -1) {
      return null;
    }

    const afterUpload = parsed.pathname.slice(uploadIndex + "/upload/".length);
    const cleaned = afterUpload.replace(/^v\d+\//, "");
    const withoutExtension = cleaned.replace(/\.[a-z0-9]+$/i, "");
    return withoutExtension || null;
  } catch (_error) {
    return null;
  }
}

async function deleteCloudinaryPhoto(photoUrl) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const publicId = extractCloudinaryPublicId(photoUrl);

  if (!cloudName || !apiKey || !apiSecret || !publicId) {
    return;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signCloudinaryParams({ public_id: publicId, timestamp }, apiSecret);
  const formData = new FormData();
  formData.append("public_id", publicId);
  formData.append("timestamp", String(timestamp));
  formData.append("api_key", apiKey);
  formData.append("signature", signature);

  await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
    method: "POST",
    body: formData,
  }).catch(() => null);
}

async function saveFoodPhoto(file) {
  if (!file) {
    return null;
  }

  if (hasCloudinaryConfig()) {
    return uploadToCloudinary(file);
  }

  if (process.env.VERCEL) {
    throw new AppError(
      "Food photo uploads on Vercel need Cloudinary environment variables configured.",
      503
    );
  }

  return saveLocally(file);
}

async function removeStoredFoodPhoto(photoUrl) {
  if (!photoUrl) {
    return;
  }

  if (isLocalPhotoUrl(photoUrl)) {
    await deleteLocalPhoto(photoUrl);
    return;
  }

  if (/cloudinary\.com/i.test(photoUrl)) {
    await deleteCloudinaryPhoto(photoUrl);
  }
}

module.exports = {
  removeStoredFoodPhoto,
  saveFoodPhoto,
};
