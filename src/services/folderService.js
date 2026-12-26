const crypto = require("crypto");
const prisma = require("../config/prisma");
const AppError = require("../helpers/appError");
const { assertUuid, parseOptionalDate } = require("../helpers/validators");

const toFolderDto = (folder) => ({
  id: folder.id,
  user_id: folder.userId,
  name: folder.name,
  color: folder.color,
  icon: folder.icon,
  sort_order: folder.sortOrder,
  note_count: folder._count?.notes ?? 0,
  created_at: folder.createdAt,
  updated_at: folder.updatedAt,
  deleted_at: folder.deletedAt ?? null,
  synced_at: folder.syncedAt,
});

const validateFolderName = (name) => {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed) {
    throw new AppError(400, "VALIDATION_ERROR", "Folder name is required.");
  }
  if (trimmed.length > 30) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Folder name must be 30 characters or fewer.",
    );
  }
  return trimmed;
};

const validateOptionalString = (value, fieldName, maxLen = 30) => {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${fieldName} must be a non-empty string.`,
    );
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${fieldName} must be ${maxLen} characters or fewer.`,
    );
  }
  return trimmed;
};

const validateSortOrder = (value) => {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "sort_order must be an integer.",
    );
  }
  return value;
};

const activeNotesCountInclude = (userId) => ({
  _count: {
    select: {
      notes: {
        where: {
          userId,
          deletedAt: null,
        },
      },
    },
  },
});

const listFolders = async (userId) => {
  const folders = await prisma.folder.findMany({
    where: {
      userId,
      deletedAt: null,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: activeNotesCountInclude(userId),
  });

  return folders.map(toFolderDto);
};

const createFolder = async (userId, payload = {}) => {
  const id =
    payload.id !== undefined
      ? assertUuid(payload.id, "id")
      : crypto.randomUUID();
  const name = validateFolderName(payload.name);

  const existing = await prisma.folder.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });

  if (existing) {
    if (existing.userId !== userId) {
      throw new AppError(
        409,
        "CONFLICT",
        "A folder with this id already exists.",
      );
    }
    throw new AppError(
      409,
      "FOLDER_EXISTS",
      "A folder with this id already exists.",
    );
  }

  const color = validateOptionalString(payload.color, "color") ?? "indigo";
  const icon = validateOptionalString(payload.icon, "icon") ?? "folder";
  const sortOrder = validateSortOrder(payload.sort_order) ?? 0;
  const createdAt =
    parseOptionalDate(payload.created_at, "created_at") ?? new Date();
  const updatedAt =
    parseOptionalDate(payload.updated_at, "updated_at") ?? createdAt;

  const folder = await prisma.folder.create({
    data: {
      id,
      userId,
      name,
      color,
      icon,
      sortOrder,
      createdAt,
      updatedAt,
    },
    include: activeNotesCountInclude(userId),
  });

  return toFolderDto(folder);
};

const updateFolder = async (userId, id, payload = {}) => {
  const validId = assertUuid(id, "id");

  const existing = await prisma.folder.findFirst({
    where: {
      id: validId,
      userId,
      deletedAt: null,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, "FOLDER_NOT_FOUND", "Folder not found.");
  }

  const data = {};

  if (Object.prototype.hasOwnProperty.call(payload, "name")) {
    data.name = validateFolderName(payload.name);
  }
  if (Object.prototype.hasOwnProperty.call(payload, "color")) {
    data.color = validateOptionalString(payload.color, "color");
  }
  if (Object.prototype.hasOwnProperty.call(payload, "icon")) {
    data.icon = validateOptionalString(payload.icon, "icon");
  }
  if (Object.prototype.hasOwnProperty.call(payload, "sort_order")) {
    data.sortOrder = validateSortOrder(payload.sort_order);
  }

  data.updatedAt =
    parseOptionalDate(payload.updated_at, "updated_at") ?? new Date();

  const updated = await prisma.folder.update({
    where: {
      id: validId,
      userId,
    },
    data,
    include: activeNotesCountInclude(userId),
  });

  return toFolderDto(updated);
};

const deleteFolder = async (userId, id) => {
  const validId = assertUuid(id, "id");
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.folder.findFirst({
      where: {
        id: validId,
        userId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(404, "FOLDER_NOT_FOUND", "Folder not found.");
    }

    const unlinked = await tx.note.updateMany({
      where: {
        folderId: validId,
        userId,
        deletedAt: null,
      },
      data: {
        folderId: null,
        updatedAt: now,
      },
    });

    await tx.folder.update({
      where: {
        id: validId,
        userId,
      },
      data: {
        deletedAt: now,
        updatedAt: now,
      },
    });

    return {
      id: validId,
      deleted_at: now,
      detached_notes: unlinked.count,
    };
  });
};

module.exports = {
  listFolders,
  createFolder,
  updateFolder,
  deleteFolder,
};
