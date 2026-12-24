const syncService = require("../services/syncService");
const { sendSuccess } = require("../helpers/apiResponse");

const push = async (req, res) => {
	const result = await syncService.pushChanges(req.user.user_id, req.body ?? {});
	return sendSuccess(res, 200, "Sync push completed.", result);
};

const pull = async (req, res) => {
	const result = await syncService.pullChanges(req.user.user_id, req.query.since);
	return sendSuccess(res, 200, "Sync pull completed.", result);
};

module.exports = {
	push,
	pull,
};
