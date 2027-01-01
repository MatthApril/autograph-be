const OpenAI = require("openai");
const prisma = require("../config/prisma");
const { randomUUID } = require("node:crypto");
const { sendError, sendSuccess } = require("../helpers/apiResponse");

const openai = new OpenAI({
	apiKey: process.env.NVIDIA_API_KEY,
	baseURL: "https://integrate.api.nvidia.com/v1",
});

const getMySessions = async (req, res) => {
	const sessions = await prisma.agentSession.findMany({
		where: {
			userId: req.user.user_id,
		},
		orderBy: {
			createdAt: "desc",
		},
	});

	return sendSuccess(res, 200, "Sessions fetched successfully.", sessions);
};

const getSessionBySessionId = async (req, res) => {
	const { sessionId } = req.params;
	const selected_session = await prisma.agentSession.findFirst({
		where: {
			userId: req.user.user_id,
			sessionId: sessionId,
		},
		include: {
			agentMessages: true,
		},
	});

	if (!selected_session) {
		return sendError(res, 404, "SESSION_NOT_FOUND", "Session not found.");
	}

	return sendSuccess(
		res,
		200,
		"Session fetched successfully.",
		selected_session,
	);
};

const chatAgent = async (req, res) => {
	const { sessionId } = req.params;

	let selected_session = await prisma.agentSession.findFirst({
		where: {
			userId: req.user.user_id,
			sessionId: sessionId,
		},
	});

	if (!selected_session) {
		selected_session = await prisma.agentSession.create({
			data: {
				userId: req.user.user_id,
				sessionId: randomUUID(),
			},
		});
	}

	const completion = await openai.chat.completions.create({
		model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
		messages: [
			{
				role: "user",
				content: "Hello, what is artificial intelligence?",
			},
		],
		temperature: 1,
		top_p: 0.95,
		max_tokens: 16384,

		parallel_tool_calls: true,

		seed: 42,
		chat_template_kwargs: { enable_thinking: true },
		stream: false,
	});

	return res.status(200).json({ completion });
};

module.exports = {
	getMySessions,
	getSessionBySessionId,
	chatAgent,
};
