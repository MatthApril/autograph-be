const express = require("express");
const router = express.Router();
const { authentication } = require("../middlewares");
const folderController = require("../controllers/folderController");

router.use(authentication);

router.get("/folders", folderController.getFolders);
router.post("/folders", folderController.createFolder);
router.patch("/folders/:id", folderController.updateFolder);
router.delete("/folders/:id", folderController.deleteFolder);

module.exports = router;
