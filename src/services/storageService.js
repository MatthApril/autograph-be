const crypto = require("crypto");
const { Storage } = require("@google-cloud/storage");
const AppError = require("../helpers/appError");

const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

let storageClient = null;

const getStorageConfig = () => {
  const bucketName = process.env.GCS_BUCKET_NAME?.trim();
  if (!bucketName) {
    throw new AppError(
      500,
      "STORAGE_NOT_CONFIGURED",
      "Google Cloud Storage bucket is not configured.",
    );
  }

  const configuredBase = process.env.GCS_PUBLIC_BASE_URL?.trim();
  const publicBaseUrl = (
    configuredBase || `https://storage.googleapis.com/${bucketName}`
  ).replace(/\/+$/, "");

  return { bucketName, publicBaseUrl };
};

const getStorageClient = () => {
  if (!storageClient) {
    storageClient = new Storage();
  }
  return storageClient;
};

const uploadProfilePicture = async (userId, buffer, mimeType) => {
  const ext = MIME_TO_EXT[mimeType];
  if (!ext) {
    throw new AppError(
      400,
      "INVALID_FILE_TYPE",
      "Only JPG, PNG, and WebP images are allowed.",
    );
  }

  const { bucketName, publicBaseUrl } = getStorageConfig();
  const objectPath = `profiles/${userId}/${crypto.randomUUID()}.${ext}`;
  const bucket = getStorageClient().bucket(bucketName);
  const file = bucket.file(objectPath);

  await file.save(buffer, {
    contentType: mimeType,
    resumable: false,
    metadata: {
      cacheControl: "public, max-age=31536000",
    },
  });

  return `${publicBaseUrl}/${objectPath}`;
};

const deleteProfilePictureByUrl = async (pictureUrl) => {
  if (typeof pictureUrl !== "string" || !pictureUrl.trim()) return;

  let config;
  try {
    config = getStorageConfig();
  } catch {
    return;
  }

  const prefix = `${config.publicBaseUrl}/`;
  if (!pictureUrl.startsWith(prefix)) {
    return;
  }

  const objectPath = pictureUrl.slice(prefix.length).split("?")[0];
  if (!objectPath) return;

  try {
    await getStorageClient()
      .bucket(config.bucketName)
      .file(objectPath)
      .delete({ ignoreNotFound: true });
  } catch (error) {
    console.error("Failed to delete GCS profile picture:", error);
  }
};

module.exports = {
  uploadProfilePicture,
  deleteProfilePictureByUrl,
};
