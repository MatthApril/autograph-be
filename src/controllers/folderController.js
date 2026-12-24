const folderService = require("../services/folderService");
const { sendSuccess } = require("../helpers/apiResponse");

const getFolders = async (req, res) => {
	const folders = await folderService.listFolders(req.user.user_id);
	return sendSuccess(res, 200, "Folders fetched successfully.", folders);
};

const createFolder = async (req, res) => {
	const folder = await folderService.createFolder(req.user.user_id, req.body);
	return sendSuccess(res, 201, "Folder created successfully.", folder);
};

const updateFolder = async (req, res) => {
	const folder = await folderService.updateFolder(
		req.user.user_id,
		req.params.id,
		req.body,
	);
	return sendSuccess(res, 200, "Folder updated successfully.", folder);
};

const deleteFolder = async (req, res) => {
	const result = await folderService.deleteFolder(
		req.user.user_id,
		req.params.id,
	);
	return sendSuccess(res, 200, "Folder deleted successfully.", result);
};

module.exports = {
	getFolders,
	createFolder,
	updateFolder,
	deleteFolder,
};
