const prisma = require("../config/prisma");
const AppError = require("../helpers/appError");
const { assertUuid, parseOptionalDate } = require("../helpers/validators");

const toFolderSyncDto = (folder) => ({
	id: folder.id,
	user_id: folder.userId,
	name: folder.name,
	color: folder.color,
	icon: folder.icon,
	sort_order: folder.sortOrder,
	created_at: folder.createdAt.toISOString(),
	updated_at: folder.updatedAt.toISOString(),
	deleted_at: folder.deletedAt ? folder.deletedAt.toISOString() : null,
	synced_at: folder.syncedAt.toISOString(),
});

const toNoteSyncDto = (note) => ({
	id: note.id,
	user_id: note.userId,
	folder_id: note.folderId ?? null,
	title: note.title,
	content: note.content,
	plain_text: note.plainText,
	has_ink: note.hasInk,
	has_image: note.hasImage,
	is_favorite: note.isFavorite,
	pinned_at: note.pinnedAt ? note.pinnedAt.toISOString() : null,
	created_at: note.createdAt.toISOString(),
	updated_at: note.updatedAt.toISOString(),
	deleted_at: note.deletedAt ? note.deletedAt.toISOString() : null,
	synced_at: note.syncedAt.toISOString(),
});

const toInkStrokeSyncDto = (stroke) => ({
	id: stroke.id,
	note_id: stroke.noteId,
	user_id: stroke.userId,
	tool: stroke.tool,
	color: stroke.color,
	width: stroke.width,
	points: stroke.points,
	z_index: stroke.zIndex,
	created_at: stroke.createdAt.toISOString(),
	updated_at: stroke.updatedAt.toISOString(),
	deleted_at: stroke.deletedAt ? stroke.deletedAt.toISOString() : null,
	synced_at: stroke.syncedAt.toISOString(),
});

const isNewer = (incomingDate, existingDate) =>
	incomingDate.getTime() > existingDate.getTime();

const requireDate = (value, fieldName) => {
	const parsed = parseOptionalDate(value, fieldName);
	if (!parsed) {
		throw new AppError(
			400,
			"VALIDATION_ERROR",
			`${fieldName} is required and must be a valid date.`,
		);
	}
	return parsed;
};

const toRejectEntry = (item, error) => ({
	id: typeof item?.id === "string" ? item.id : null,
	code: error instanceof AppError ? error.code : "INTERNAL",
	message:
		error instanceof AppError ? error.message : "Failed to sync this item.",
});

const pushFolder = async (db, userId, item) => {
	const id = assertUuid(item?.id, "id");
	const name = typeof item?.name === "string" ? item.name.trim() : "";
	if (!name || name.length > 30) {
		throw new AppError(400, "VALIDATION_ERROR", "Folder name must contain 1–30 characters.");
	}
	const color =
		typeof item?.color === "string" && item.color.trim()
			? item.color.trim()
			: "indigo";
	const icon =
		typeof item?.icon === "string" && item.icon.trim()
			? item.icon.trim()
			: "folder";
	const sortOrder = Number.isInteger(item?.sort_order) ? item.sort_order : 0;
	const createdAt = requireDate(item?.created_at, "created_at");
	const updatedAt = requireDate(item?.updated_at, "updated_at");
	const deletedAt = parseOptionalDate(item?.deleted_at, "deleted_at") ?? null;

	const existing = await db.folder.findUnique({ where: { id } });
	if (existing) {
		if (existing.userId !== userId) {
			throw new AppError(
				409,
				"CONFLICT",
				"A folder with this id belongs to another user.",
			);
		}
		if (!isNewer(updatedAt, existing.updatedAt)) {
			return { status: "skipped", id, updated_at: updatedAt.toISOString() };
		}
		await db.folder.update({
			where: { id, userId },
			data: { name, color, icon, sortOrder, updatedAt, deletedAt },
		});
        if (deletedAt) await db.note.updateMany({
            where: { userId, folderId: id }, data: { folderId: null, syncedAt: new Date() },
        });
		return { status: "accepted", id, updated_at: updatedAt.toISOString() };
	}

	await db.folder.create({
		data: {
			id,
			userId,
			name,
			color,
			icon,
			sortOrder,
			createdAt,
			updatedAt,
			deletedAt,
		},
	});
	return { status: "accepted", id, updated_at: updatedAt.toISOString() };
};

const pushNote = async (db, userId, item) => {
	const id = assertUuid(item?.id, "id");
	const createdAt = requireDate(item?.created_at, "created_at");
	const updatedAt = requireDate(item?.updated_at, "updated_at");
	const deletedAt = parseOptionalDate(item?.deleted_at, "deleted_at") ?? null;
	const pinnedAt = parseOptionalDate(item?.pinned_at, "pinned_at") ?? null;

	let folderId = null;
	if (item?.folder_id !== undefined && item?.folder_id !== null) {
		const validFolderId = assertUuid(item.folder_id, "folder_id");
		// A note cannot remain attached to a deleted folder.
		const folder = await db.folder.findFirst({
			where: { id: validFolderId, userId },
			select: { id: true, deletedAt: true },
		});
		if (!folder) {
			throw new AppError(404, "FOLDER_NOT_FOUND", "Folder not found.");
		}
		folderId = folder.deletedAt ? null : validFolderId;
	}

	const title = typeof item?.title === "string" ? item.title : "";
	const plainText = typeof item?.plain_text === "string" ? item.plain_text : "";
	const content =
		item?.content &&
		typeof item.content === "object" &&
		!Array.isArray(item.content)
			? item.content
			: { v: 1, blocks: [] };
	const hasInk = Boolean(item?.has_ink);
	const hasImage = Boolean(item?.has_image);
	const isFavorite = Boolean(item?.is_favorite);

	const existing = await db.note.findUnique({ where: { id } });
	if (existing) {
		if (existing.userId !== userId) {
			throw new AppError(
				409,
				"CONFLICT",
				"A note with this id belongs to another user.",
			);
		}
		if (!isNewer(updatedAt, existing.updatedAt)) {
			return { status: "skipped", id, updated_at: updatedAt.toISOString() };
		}
		await db.note.update({
			where: { id, userId },
			data: {
				folderId,
				title,
				content,
				plainText,
				hasInk,
				hasImage,
				isFavorite,
				pinnedAt,
				updatedAt,
				deletedAt,
			},
		});
		return { status: "accepted", id, updated_at: updatedAt.toISOString() };
	}

	await db.note.create({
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
			deletedAt,
		},
	});
	return { status: "accepted", id, updated_at: updatedAt.toISOString() };
};

const pushInkStroke = async (db, userId, item) => {
	const id = assertUuid(item?.id, "id");
	const noteId = assertUuid(item?.note_id, "note_id");
	const createdAt = requireDate(item?.created_at, "created_at");
	const updatedAt = requireDate(item?.updated_at, "updated_at");
	const deletedAt = parseOptionalDate(item?.deleted_at, "deleted_at") ?? null;

	// Do not filter deletedAt: null so tombstoned notes still satisfy the FK
	const note = await db.note.findFirst({
		where: { id: noteId, userId },
		select: { id: true },
	});
	if (!note) {
		throw new AppError(404, "NOTE_NOT_FOUND", "Parent note not found.");
	}

	const tool =
		typeof item?.tool === "string" && item.tool.trim()
			? item.tool.trim()
			: "pen";
	const color =
		typeof item?.color === "string" && item.color.trim()
			? item.color.trim()
			: "#FF000000";
	const width =
		typeof item?.width === "number" && Number.isFinite(item.width)
			? item.width
			: 0.006;
	const points = Array.isArray(item?.points) ? item.points : [];
	const zIndex = Number.isInteger(item?.z_index) ? item.z_index : 0;

	const existing = await db.inkStroke.findUnique({ where: { id } });
	if (existing) {
		if (existing.userId !== userId) {
			throw new AppError(
				409,
				"CONFLICT",
				"An ink stroke with this id belongs to another user.",
			);
		}
		if (!isNewer(updatedAt, existing.updatedAt)) {
			return { status: "skipped", id, updated_at: updatedAt.toISOString() };
		}
		await db.inkStroke.update({
			where: { id, userId },
			data: { noteId, tool, color, width, points, zIndex, updatedAt, deletedAt },
		});
		return { status: "accepted", id, updated_at: updatedAt.toISOString() };
	}

	await db.inkStroke.create({
		data: {
			id,
			noteId,
			userId,
			tool,
			color,
			width,
			points,
			zIndex,
			createdAt,
			updatedAt,
			deletedAt,
		},
	});
	return { status: "accepted", id, updated_at: updatedAt.toISOString() };
};

const processBatch = async (userId, items, handler) => {
	const accepted = [];
	const skipped = [];
	const rejected = [];

	if (!Array.isArray(items)) {
		return { accepted, skipped, rejected };
	}

	for (const item of items) {
		try {
			const res = await prisma.$transaction(async (tx) => {
                // Prevent concurrent sync pushes for this account from racing a version check.
                await tx.$executeRaw`SELECT pg_advisory_xact_lock(${userId}::bigint)`;
                return handler(tx, userId, item);
            });
			if (res.status === "accepted") {
				accepted.push({ id: res.id, updated_at: res.updated_at });
			} else {
				skipped.push({ id: res.id, updated_at: res.updated_at });
			}
		} catch (error) {
			if (!(error instanceof AppError)) {
				console.error("Sync push item error:", error);
			}
			rejected.push(toRejectEntry(item, error));
		}
	}

	return { accepted, skipped, rejected };
};

const pushChanges = async (userId, payload = {}) => {
	const foldersResult = await processBatch(userId, payload.folders, pushFolder);
	const notesResult = await processBatch(userId, payload.notes, pushNote);
	const strokesResult = await processBatch(
		userId,
		payload.ink_strokes,
		pushInkStroke,
	);

	return {
		accepted: {
			folders: foldersResult.accepted,
			notes: notesResult.accepted,
			ink_strokes: strokesResult.accepted,
		},
		skipped: {
			folders: foldersResult.skipped,
			notes: notesResult.skipped,
			ink_strokes: strokesResult.skipped,
		},
		rejected: {
			folders: foldersResult.rejected,
			notes: notesResult.rejected,
			ink_strokes: strokesResult.rejected,
		},
		server_time: new Date().toISOString(),
	};
};

const pullChanges = async (userId, sinceRaw) => prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${userId}::bigint)`;
	const hasSince = typeof sinceRaw === "string" && sinceRaw.trim() !== "";
	const sinceDate = hasSince ? parseOptionalDate(sinceRaw.trim(), "since") : null;
	const serverTime = new Date();

	// Inclusive overlap also covers equal-millisecond writes by ordinary CRUD routes.
    const where = { userId, syncedAt: {
        ...(sinceDate ? { gte: new Date(sinceDate.getTime() - 60_000) } : {}),
        lte: serverTime,
    } };

	// Never filter deletedAt: null so tombstones propagate across devices
	const [folders, notes, inkStrokes] = await Promise.all([
		tx.folder.findMany({ where, orderBy: { syncedAt: "asc" } }),
		tx.note.findMany({ where, orderBy: { syncedAt: "asc" } }),
		tx.inkStroke.findMany({ where, orderBy: { syncedAt: "asc" } }),
	]);

	const cursor = serverTime.toISOString();

	return {
		folders: folders.map(toFolderSyncDto),
		notes: notes.map(toNoteSyncDto),
		ink_strokes: inkStrokes.map(toInkStrokeSyncDto),
		cursor,
	};
});

module.exports = {
	pushChanges,
	pullChanges,
};
