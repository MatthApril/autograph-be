require("dotenv").config();

const express = require("express");
const { connectRedis } = require("./src/config/redisClient");
const mainRouter = require("./src/routes/index");
const AppError = require("./src/helpers/appError");
const { sendError } = require("./src/helpers/apiResponse");

const app = express();

const port = process.env.APP_PORT || 3000;
const prefix = process.env.APP_PREFIX || "/api";

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(prefix, mainRouter.authRouter);
app.use(prefix, mainRouter.profileRouter);
app.use(prefix, mainRouter.noteRouter);
app.use(prefix, mainRouter.folderRouter);
app.use(prefix, mainRouter.syncRouter);
app.use(prefix, mainRouter.agentRouter);

app.get("/health", (req, res) => {
	res.status(200).json({
		status: "ok",
		uptime: process.uptime(),
		timestamp: Date.now(),
	});
});

app.use((err, _req, res, _next) => {
	if (err instanceof AppError) {
		return sendError(res, err.status, err.code, err.message, err.data);
	}
	console.error("Unhandled error:", err);
	return sendError(res, 500, "INTERNAL", "Internal Server Error");
});

const startServer = async () => {
	try {
		await connectRedis();
		console.log("Redis connected successfully");
		app.listen(port, "0.0.0.0", () => {
			console.log(`Server running on port ${port}`);
		});
	} catch (error) {
		console.error("Failed to start server:", error);
		process.exit(1);
	}
};

startServer();
