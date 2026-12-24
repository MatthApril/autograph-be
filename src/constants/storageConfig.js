const multer = require("multer");
const fs = require("fs");
const path = require("path");

const profileStorageConfig = multer.diskStorage({
  destination: (req, file, callback) => {
    const folderName = "uploads/profiles";

    if (!fs.existsSync(folderName)) {
      fs.mkdirSync(folderName, { recursive: true });
    }

    callback(null, folderName);
  },

  filename: (req, file, callback) => {
    const fileExt = path.extname(file.originalname).toLowerCase();

    const fileName = `${req.body.profile_name}-${Date.now()}-${Math.round(
      Math.random() * 1e9,
    )}${fileExt}`;

    req.body.profile_icon = `/uploads/profiles/${fileName}`;

    callback(null, fileName);
  },
});

const memoryStorageConfig = multer.memoryStorage();

module.exports = {
  profileStorageConfig,
};
