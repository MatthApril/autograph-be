const noteService = require("../services/noteService");
const { sendSuccess } = require("../helpers/apiResponse");

const getNotes = async (req, res) => {
	const notes = await noteService.listNotes(req.user.user_id, {
		folder_id: req.query.folder_id,
		pinned: req.query.pinned,
		favorite: req.query.favorite,
		q: req.query.q,
	});
	return sendSuccess(res, 200, "Notes fetched successfully.", notes);
};

const getNoteById = async (req, res) => {
	const note = await noteService.getNoteById(req.user.user_id, req.params.id);
	return sendSuccess(res, 200, "Note fetched successfully.", note);
};

const createNote = async (req, res) => {
	const note = await noteService.createNote(req.user.user_id, req.body);
	return sendSuccess(res, 201, "Note created successfully.", note);
};

const updateNote = async (req, res) => {
	const note = await noteService.updateNote(
		req.user.user_id,
		req.params.id,
		req.body,
	);
	return sendSuccess(res, 200, "Note updated successfully.", note);
};

const deleteNote = async (req, res) => {
	const result = await noteService.softDeleteNote(
		req.user.user_id,
		req.params.id,
	);
	return sendSuccess(res, 200, "Note deleted successfully.", result);
};

const hardDeleteAllNotes = async (req, res) => {
	const result = await noteService.hardDeleteAllNotes(req.user.user_id);
	return sendSuccess(
		res,
		200,
		"All notes permanently deleted successfully.",
		result,
	);
};

const hardDeleteNote = async (req, res) => {
	const result = await noteService.hardDeleteNote(
		req.user.user_id,
		req.params.id,
	);
	return sendSuccess(
		res,
		200,
		"Note permanently deleted successfully.",
		result,
	);
};

module.exports = {
	getNotes,
	getNoteById,
	createNote,
	updateNote,
	deleteNote,
	hardDeleteNote,
	hardDeleteAllNotes,
};
