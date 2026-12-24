const jwt = require("jsonwebtoken");
const { sendError } = require("../helpers/apiResponse");

const authentication = async (req, res, next) => {
	try {
		const header = req.headers.authorization ?? "";
		const access_token = header.startsWith("Bearer ") ? header.slice(7) : null;

		if (!access_token) {
			return sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
		}

		const decoded = jwt.verify(access_token, process.env.ACCESS_TOKEN_SECRET);

		if (!Number.isInteger(decoded.user_id)) {
			return sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
		}

		req.user = decoded;
		next();
	} catch (error) {
		if (error.name === "TokenExpiredError") {
			return sendError(res, 401, "TOKEN_EXPIRED", "Access token has expired.");
		}

		return sendError(res, 401, "UNAUTHORIZED", "Unauthorized");
	}
};

module.exports = authentication;
