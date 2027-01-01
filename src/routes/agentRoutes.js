const express = require("express");
const router = express.Router();
const { authentication } = require("../middlewares");
const agentController = require("../controllers/agentController");

router.use(authentication);

router.get("/agent/session", agentController.getMySessions);
router.get("/agent/session/:sessionId", agentController.getSessionBySessionId);
router.post("/agent/session/:sessionId/chat", agentController.chatAgent);

module.exports = router;
