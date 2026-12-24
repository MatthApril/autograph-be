const multer = require("multer");
const { sendError } = require("../helpers/apiResponse");
const AppError = require("../helpers/appError");

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new AppError(
          400,
          "INVALID_FILE_TYPE",
          "Only JPG, PNG, and WebP images are allowed.",
        ),
      );
    }
    return cb(null, true);
  },
});

const uploadProfilePicture = (req, res, next) => {
  upload.single("picture")(req, res, (err) => {
    if (!err) return next();

    if (err instanceof AppError) {
      return sendError(res, err.status, err.code, err.message, err.data);
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return sendError(
          res,
          413,
          "FILE_TOO_LARGE",
          "Profile picture must be 2 MB or smaller.",
        );
      }
      return sendError(
        res,
        400,
        "UPLOAD_ERROR",
        err.message || "Invalid file upload.",
      );
    }

    return next(err);
  });
};

module.exports = uploadProfilePicture;
