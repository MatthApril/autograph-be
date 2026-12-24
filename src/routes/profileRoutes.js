const express = require("express");
const router = express.Router();
const { authentication, uploadProfilePicture } = require("../middlewares");
const profileController = require("../controllers/profileController");

router.use(authentication);

router.get("/profile", profileController.getProfile);
router.patch("/profile", profileController.updateProfile);
router.post(
	"/profile/picture",
	uploadProfilePicture,
	profileController.uploadProfilePicture,
);
router.delete("/profile/picture", profileController.deleteProfilePicture);
router.patch("/profile/password", profileController.updatePassword);

module.exports = router;
