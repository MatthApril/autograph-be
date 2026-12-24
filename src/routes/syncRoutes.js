const express = require("express");
const router = express.Router();
const { authentication } = require("../middlewares");
const syncController = require("../controllers/syncController");

router.use(authentication);

router.post("/sync/push", syncController.push);
router.get("/sync/pull", syncController.pull);

module.exports = router;
