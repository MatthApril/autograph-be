const AppError = require("./appError");

const UUID_PATTERN =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isValidUuid = (value) =>
	typeof value === "string" && UUID_PATTERN.test(value.trim());

const assertUuid = (value, fieldName = "id") => {
	if (!isValidUuid(value)) {
		throw new AppError(
			400,
			"VALIDATION_ERROR",
			`${fieldName} must be a valid UUID.`,
		);
	}
	return value.trim();
};

const parseOptionalDate = (value, fieldName) => {
	if (value === undefined) return undefined;
	if (value === null || value === "") return null;

	const date = new Date(value);
	if (Number.isNaN(date.getTime())) {
		throw new AppError(
			400,
			"VALIDATION_ERROR",
			`${fieldName} must be a valid date.`,
		);
	}
	return date;
};

const parseBooleanQuery = (value, fieldName) => {
	if (value === undefined) return undefined;
	if (value === "true" || value === true) return true;
	if (value === "false" || value === false) return false;
	throw new AppError(
		400,
		"VALIDATION_ERROR",
		`${fieldName} must be 'true' or 'false'.`,
	);
};

module.exports = {
	isValidUuid,
	assertUuid,
	parseOptionalDate,
	parseBooleanQuery,
};
