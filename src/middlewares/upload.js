const multer = require("multer");
const path = require("path");

const { profileStorageConfig } = require("../constants/storageConfig");

const imageFileFilter = (req, file, callback) => {
  const fileTypes = /jpg|png|webp/;

  const fileExt = path.extname(file.originalname).toLowerCase();
  const cekExt = fileTypes.test(fileExt);

  const cekMimeType = fileTypes.test(file.mimetype);

  if (cekExt && cekMimeType) {
    callback(null, true);
  } else {
    callback(new Error("Invalid file type"));
  }
};

const uploadProfilePicture = multer({
  storage: profileStorageConfig,
  limits: {
    fileSize: 2 * 1024 * 1024,
  },
  fileFilter: imageFileFilter,
});

module.exports = {
  uploadProfilePicture,
};
