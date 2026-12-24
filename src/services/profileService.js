const bcrypt = require("bcrypt");
const prisma = require("../config/prisma");
const AppError = require("../helpers/appError");
const storageService = require("./storageService");

const toProfileDto = (user) => ({
  user_id: user.user_id,
  name: user.name,
  email: user.email,
  picture: user.picture ?? null,
  has_password: Boolean(user.password),
  created_at: user.createdAt,
  updated_at: user.updatedAt ?? null,
});

const findActiveUser = async (userId) => {
  const user = await prisma.users.findFirst({
    where: {
      user_id: userId,
      deletedAt: null,
    },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found.");
  }

  return user;
};

const getProfile = async (userId) => {
  const user = await findActiveUser(userId);
  return toProfileDto(user);
};

const updateProfile = async (userId, payload = {}) => {
  const name = typeof payload.name === "string" ? payload.name.trim() : "";
  if (!name) {
    throw new AppError(400, "VALIDATION_ERROR", "Name is required.");
  }
  if (name.length > 100) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Name must be 100 characters or fewer.",
    );
  }

  await findActiveUser(userId);

  const updated = await prisma.users.update({
    where: { user_id: userId },
    data: {
      name,
      updatedAt: new Date(),
    },
  });

  return toProfileDto(updated);
};

const updateProfilePicture = async (userId, file) => {
  if (!file || !file.buffer) {
    throw new AppError(
      400,
      "FILE_REQUIRED",
      "Profile picture file is required.",
    );
  }

  const user = await findActiveUser(userId);
  const oldPicture = user.picture;

  const newPictureUrl = await storageService.uploadProfilePicture(
    userId,
    file.buffer,
    file.mimetype,
  );

  let updated;
  try {
    updated = await prisma.users.update({
      where: { user_id: userId },
      data: {
        picture: newPictureUrl,
        updatedAt: new Date(),
      },
    });
  } catch (error) {
    await storageService.deleteProfilePictureByUrl(newPictureUrl);
    throw error;
  }

  // Best-effort cleanup of previous avatar after DB commit succeeds.
  await storageService.deleteProfilePictureByUrl(oldPicture);

  return toProfileDto(updated);
};

const deleteProfilePicture = async (userId) => {
  const user = await findActiveUser(userId);
  const oldPicture = user.picture;

  const updated = await prisma.users.update({
    where: { user_id: userId },
    data: {
      picture: null,
      updatedAt: new Date(),
    },
  });

  await storageService.deleteProfilePictureByUrl(oldPicture);

  return toProfileDto(updated);
};

const changePassword = async (userId, payload = {}) => {
  const { current_password, new_password, confirm_password } = payload;

  const user = await findActiveUser(userId);

  if (!user.password) {
    throw new AppError(
      400,
      "PASSWORD_NOT_AVAILABLE",
      "Password change is only available for email accounts.",
    );
  }

  if (typeof current_password !== "string" || !current_password) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Current password is required.",
    );
  }

  if (typeof new_password !== "string" || new_password.length < 8) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "New password must be at least 8 characters.",
    );
  }

  if (confirm_password !== undefined && new_password !== confirm_password) {
    throw new AppError(400, "PASSWORD_MISMATCH", "Passwords do not match.");
  }

  const valid = await bcrypt.compare(current_password, user.password);
  if (!valid) {
    throw new AppError(
      401,
      "INVALID_CURRENT_PASSWORD",
      "Current password is incorrect.",
    );
  }

  const hashedPassword = await bcrypt.hash(new_password, 10);

  await prisma.users.update({
    where: { user_id: userId },
    data: {
      password: hashedPassword,
      updatedAt: new Date(),
    },
  });

  return null;
};

module.exports = {
  getProfile,
  updateProfile,
  updateProfilePicture,
  deleteProfilePicture,
  changePassword,
};
