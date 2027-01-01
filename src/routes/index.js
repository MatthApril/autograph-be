const authRouter = require("./authRoutes");
const profileRouter = require("./profileRoutes");
const noteRouter = require("./noteRoutes");
const folderRouter = require("./folderRoutes");
const syncRouter = require("./syncRoutes");
const agentRouter = require("./agentRoutes");

module.exports = {
	authRouter,
	profileRouter,
	noteRouter,
	folderRouter,
	syncRouter,
	agentRouter,
};
