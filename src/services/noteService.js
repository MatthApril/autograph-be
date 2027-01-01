const prisma = require("../config/prisma");
const AppError = require("../helpers/appError");
const {
	assertUuid,
	parseOptionalDate,
	parseBooleanQuery,
} = require("../helpers/validators");

const toNoteDto = (note) => ({
	id: note.id,
	user_id: note.userId,
	folder_id: note.folderId ?? null,
	title: note.title,
	content: note.content,
	plain_text: note.plainText,
	has_ink: note.hasInk,
	has_image: note.hasImage,
	is_favorite: note.isFavorite,
	pinned_at: note.pinnedAt ?? null,
	created_at: note.createdAt,
	updated_at: note.updatedAt,
	deleted_at: note.deletedAt ?? null,
	synced_at: note.syncedAt,
});

const assertFolderOwnership = async (userId, folderId) => {
	if (folderId === null || folderId === undefined) return;

	const validFolderId = assertUuid(folderId, "folder_id");
	const folder = await prisma.folder.findFirst({
		where: {
			id: validFolderId,
			userId,
			deletedAt: null,
		},
		select: { id: true },
	});

	if (!folder) {
		throw new AppError(404, "FOLDER_NOT_FOUND", "Folder not found.");
	}
};

const assertBooleanField = (value, fieldName) => {
	if (value === undefined) return undefined;
	if (typeof value !== "boolean") {
		throw new AppError(
			400,
			"VALIDATION_ERROR",
			`${fieldName} must be a boolean.`,
		);
	}
	return value;
};

const assertStringField = (value, fieldName) => {
	if (value === undefined) return undefined;
	if (typeof value !== "string") {
		throw new AppError(
			400,
			"VALIDATION_ERROR",
			`${fieldName} must be a string.`,
		);
	}
	return value;
};

const assertContentField = (value) => {
	if (value === undefined) return undefined;
	if (value === null || typeof value !== "object" || Array.isArray(value)) {
		throw new AppError(
			400,
			"VALIDATION_ERROR",
			"content must be a JSON object.",
		);
	}
	return value;
};

const listNotes = async (userId, filters = {}) => {
	const where = {
		userId,
		deletedAt: null,
	};

	if (filters.folder_id !== undefined && filters.folder_id !== "") {
		const rawFolderId = String(filters.folder_id).trim();
		if (rawFolderId === "null" || rawFolderId === "unfiled") {
			where.folderId = null;
		} else {
			where.folderId = assertUuid(rawFolderId, "folder_id");
		}
	}

	const pinned = parseBooleanQuery(filters.pinned, "pinned");
	if (pinned === true) {
		where.pinnedAt = { not: null };
	} else if (pinned === false) {
		where.pinnedAt = null;
	}

	const favorite = parseBooleanQuery(filters.favorite, "favorite");
	if (favorite !== undefined) {
		where.isFavorite = favorite;
	}

	if (typeof filters.q === "string") {
		const q = filters.q.trim();
		if (q.length > 0) {
			where.OR = [
				{ title: { contains: q, mode: "insensitive" } },
				{ plainText: { contains: q, mode: "insensitive" } },
			];
		}
	}

	const notes = await prisma.note.findMany({
		where,
		orderBy: [
			{ pinnedAt: { sort: "desc", nulls: "last" } },
			{ updatedAt: "desc" },
		],
	});

	return notes.map(toNoteDto);
};

const getNoteById = async (userId, id) => {
	const validId = assertUuid(id, "id");
	const note = await prisma.note.findFirst({
		where: {
			id: validId,
			userId,
			deletedAt: null,
		},
	});

	if (!note) {
		throw new AppError(404, "NOTE_NOT_FOUND", "Note not found.");
	}

	return toNoteDto(note);
};

const createNote = async (userId, payload = {}) => {
	const id = assertUuid(payload.id, "id");

	const existing = await prisma.note.findUnique({
		where: { id },
		select: { id: true, userId: true },
	});

	if (existing) {
		if (existing.userId !== userId) {
			throw new AppError(
				409,
				"CONFLICT",
				"A note with this id already exists.",
			);
		}
		throw new AppError(
			409,
			"NOTE_EXISTS",
			"A note with this id already exists.",
		);
	}

	let folderId = null;
	if (payload.folder_id !== undefined && payload.folder_id !== null) {
		folderId = assertUuid(payload.folder_id, "folder_id");
		await assertFolderOwnership(userId, folderId);
	}

	const title = assertStringField(payload.title, "title") ?? "";
	const plainText = assertStringField(payload.plain_text, "plain_text") ?? "";
	const content = assertContentField(payload.content) ?? { v: 1, blocks: [] };
	const hasInk = assertBooleanField(payload.has_ink, "has_ink") ?? false;
	const hasImage = assertBooleanField(payload.has_image, "has_image") ?? false;
	const isFavorite =
		assertBooleanField(payload.is_favorite, "is_favorite") ?? false;
	const pinnedAt = parseOptionalDate(payload.pinned_at, "pinned_at") ?? null;
	const createdAt =
		parseOptionalDate(payload.created_at, "created_at") ?? new Date();
	const updatedAt =
		parseOptionalDate(payload.updated_at, "updated_at") ?? createdAt;

	const note = await prisma.note.create({
		data: {
			id,
			userId,
			folderId,
			title,
			content,
			plainText,
			hasInk,
			hasImage,
			isFavorite,
			pinnedAt,
			createdAt,
			updatedAt,
		},
	});

	return toNoteDto(note);
};

const updateNote = async (userId, id, payload = {}) => {
	const validId = assertUuid(id, "id");

	const existing = await prisma.note.findFirst({
		where: {
			id: validId,
			userId,
			deletedAt: null,
		},
		select: { id: true },
	});

	if (!existing) {
		throw new AppError(404, "NOTE_NOT_FOUND", "Note not found.");
	}

	const data = {};

	if (Object.prototype.hasOwnProperty.call(payload, "folder_id")) {
		if (payload.folder_id === null) {
			data.folderId = null;
		} else {
			const folderId = assertUuid(payload.folder_id, "folder_id");
			await assertFolderOwnership(userId, folderId);
			data.folderId = folderId;
		}
	}

	if (Object.prototype.hasOwnProperty.call(payload, "title")) {
		data.title = assertStringField(payload.title, "title");
	}
	if (Object.prototype.hasOwnProperty.call(payload, "content")) {
		data.content = assertContentField(payload.content);
	}
	if (Object.prototype.hasOwnProperty.call(payload, "plain_text")) {
		data.plainText = assertStringField(payload.plain_text, "plain_text");
	}
	if (Object.prototype.hasOwnProperty.call(payload, "has_ink")) {
		data.hasInk = assertBooleanField(payload.has_ink, "has_ink");
	}
	if (Object.prototype.hasOwnProperty.call(payload, "has_image")) {
		data.hasImage = assertBooleanField(payload.has_image, "has_image");
	}
	if (Object.prototype.hasOwnProperty.call(payload, "is_favorite")) {
		data.isFavorite = assertBooleanField(payload.is_favorite, "is_favorite");
	}
	if (Object.prototype.hasOwnProperty.call(payload, "pinned_at")) {
		data.pinnedAt = parseOptionalDate(payload.pinned_at, "pinned_at");
	}

	data.updatedAt =
		parseOptionalDate(payload.updated_at, "updated_at") ?? new Date();

	const updated = await prisma.note.update({
		where: {
			id: validId,
			userId,
		},
		data,
	});

	return toNoteDto(updated);
};

const softDeleteNote = async (userId, id) => {
	const validId = assertUuid(id, "id");

	const existing = await prisma.note.findFirst({
		where: {
			id: validId,
			userId,
			deletedAt: null,
		},
		select: { id: true },
	});

	if (!existing) {
		throw new AppError(404, "NOTE_NOT_FOUND", "Note not found.");
	}

	const now = new Date();
	const deleted = await prisma.note.update({
		where: {
			id: validId,
			userId,
		},
		data: {
			deletedAt: now,
			updatedAt: now,
		},
		select: {
			id: true,
			deletedAt: true,
		},
	});

	return {
		id: deleted.id,
		deleted_at: deleted.deletedAt,
	};
};

const hardDeleteNote = async (userId, id) => {
	const validId = assertUuid(id, "id");

	const existing = await prisma.note.findFirst({
		where: {
			id: validId,
			userId,
		},
		select: { id: true },
	});

	if (!existing) {
		throw new AppError(404, "NOTE_NOT_FOUND", "Note not found.");
	}

	const deleted = await prisma.note.delete({
		where: {
			id: validId,
			userId,
		},
		select: {
			id: true,
		},
	});

	return {
		id: deleted.id,
	};
};

const hardDeleteAllNotes = async (userId) => {
	const deleted = await prisma.note.deleteMany({
		where: {
			userId,
			deletedAt: {
				not: null,
			},
		},
	});

	return deleted;
};

module.exports = {
	listNotes,
	getNoteById,
	createNote,
	updateNote,
	softDeleteNote,
	hardDeleteNote,
	hardDeleteAllNotes,
};
