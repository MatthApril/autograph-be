const profileService = require("../services/profileService");
const { sendSuccess } = require("../helpers/apiResponse");

const getProfile = async (req, res) => {
	const profile = await profileService.getProfile(req.user.user_id);
	return sendSuccess(res, 200, "Profile fetched successfully.", profile);
};

const updateProfile = async (req, res) => {
	const profile = await profileService.updateProfile(
		req.user.user_id,
		req.body,
	);
	return sendSuccess(res, 200, "Profile updated successfully.", profile);
};

const uploadProfilePicture = async (req, res) => {
	const profile = await profileService.updateProfilePicture(
		req.user.user_id,
		req.file,
	);
	return sendSuccess(
		res,
		200,
		"Profile picture updated successfully.",
		profile,
	);
};

const deleteProfilePicture = async (req, res) => {
	const profile = await profileService.deleteProfilePicture(req.user.user_id);
	return sendSuccess(
		res,
		200,
		"Profile picture removed successfully.",
		profile,
	);
};

const updatePassword = async (req, res) => {
	await profileService.changePassword(req.user.user_id, req.body);
	return sendSuccess(res, 200, "Password updated successfully.");
};

module.exports = {
	getProfile,
	updateProfile,
	uploadProfilePicture,
	deleteProfilePicture,
	updatePassword,
};
