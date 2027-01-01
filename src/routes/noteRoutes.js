const express = require("express");
const router = express.Router();
const { authentication } = require("../middlewares");
const noteController = require("../controllers/noteController");

router.use(authentication);

router.get("/notes", noteController.getNotes);
router.get("/notes/:id", noteController.getNoteById);
router.post("/notes", noteController.createNote);
router.patch("/notes/:id", noteController.updateNote);
router.delete("/notes/permanently", noteController.hardDeleteAllNotes);
router.delete("/notes/:id/permanently", noteController.hardDeleteNote);
router.delete("/notes/:id", noteController.deleteNote);

module.exports = router;
