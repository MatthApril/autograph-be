const { OAuth2Client } = require("google-auth-library");
const prisma = require("../config/prisma");
const {
	generateAccessToken,
	generateRefreshToken,
} = require("../helpers/jwtKeyGenerator");
const googleClient = new OAuth2Client();
const bcrypt = require("bcrypt");
const generateOTP = require("../helpers/generateOTP");
const { transporter } = require("../constants/transporter");
const mailOptions = require("../constants/mailOptions");
const renderOTPTemplate = require("../helpers/renderOTPTemplate");
const { redisClient } = require("../config/redisClient");
const jwt = require("jsonwebtoken");
const { sendSuccess, sendError } = require("../helpers/apiResponse");
const {
	OTP_TTL_SECONDS,
	PENDING_TTL_SECONDS,
	RESEND_COOLDOWN_SECONDS,
	MAX_ATTEMPTS,
} = require("../constants/otp");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (email) =>
	typeof email === "string" ? email.trim().toLowerCase() : "";

const pendingKey = (email) => `register:${email}`;
const nowSeconds = () => Math.floor(Date.now() / 1000);

const savePending = (email, pending) =>
	redisClient.set(pendingKey(email), JSON.stringify(pending), {
		EX: PENDING_TTL_SECONDS,
	});

const sendOtpEmail = (email, otp) =>
	transporter.sendMail(
		mailOptions(email, "Autograph - Verify Your Email", renderOTPTemplate(otp)),
	);

const otpTiming = (email) => ({
	email,
	otp_expires_in: OTP_TTL_SECONDS,
	resend_available_in: RESEND_COOLDOWN_SECONDS,
});

const publicUser = (user) => ({
	user_id: user.user_id,
	name: user.name,
	email: user.email,
	picture: user.picture ?? null,
	isNewUser: user.isNewUser ?? false,
});

const issueSession = (user) => ({
	user: publicUser(user),
	access_token: generateAccessToken(user),
	refresh_token: user.refresh_token,
});

const login = async (req, res) => {
	const email = normalizeEmail(req.body?.email);
	const password =
		typeof req.body?.password === "string" ? req.body.password : "";

	try {
		const user = await prisma.users.findUnique({ where: { email } });

		const valid =
			user?.password ? await bcrypt.compare(password, user.password) : false;

		if (!valid) {
			return sendError(
				res,
				401,
				"INVALID_CREDENTIALS",
				"Incorrect email or password.",
			);
		}

		user.password = undefined; // Remove password from user object before sending response
		console.log(user);
		return sendSuccess(res, 200, "Login successful.", issueSession(user));
	} catch (error) {
		console.error("Error logging in:", error);
		return sendError(res, 500, "INTERNAL", "Internal Server Error");
	}
};

const register = async (req, res) => {
	const email = normalizeEmail(req.body?.email);
	const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
	const { password, confirm_password } = req.body ?? {};

	try {
		if (
			!name ||
			!EMAIL_PATTERN.test(email) ||
			typeof password !== "string" ||
			password.length < 8
		) {
			return sendError(
				res,
				400,
				"VALIDATION_ERROR",
				"Please enter a name, a valid email and a password of at least 8 characters.",
			);
		}

		if (password !== confirm_password) {
			return sendError(
				res,
				400,
				"PASSWORD_MISMATCH",
				"Passwords do not match!",
			);
		}

		const existingUser = await prisma.users.findUnique({ where: { email } });
		if (existingUser) {
			return sendError(res, 409, "EMAIL_TAKEN", "Email already registered!");
		}

		const otp = generateOTP();
		const pending = {
			name,
			email,
			password: await bcrypt.hash(password, 10),
			otp,
			otpExpiresAt: nowSeconds() + OTP_TTL_SECONDS,
			lastSentAt: nowSeconds(),
			attempts: 0,
		};

		const saved = await redisClient.set(
			pendingKey(email),
			JSON.stringify(pending),
			{
				EX: PENDING_TTL_SECONDS,
				NX: true,
			},
		);

		if (!saved) {
			return sendError(
				res,
				409,
				"VERIFICATION_PENDING",
				"Please verify your email before registering again!",
			);
		}

		try {
			await sendOtpEmail(email, otp);
		} catch (mailError) {
			await redisClient.del(pendingKey(email));
			console.error("Error sending OTP email:", mailError);
		}

		return sendSuccess(
			res,
			200,
			"Verification code sent successfully.",
			otpTiming(email),
		);
	} catch (error) {
		console.error("Error registering user:", error);
		return sendError(res, 500, "INTERNAL", "Internal Server Error");
	}
};

const verifyEmail = async (req, res) => {
	const email = normalizeEmail(req.body?.email);
	const otp = String(req.body?.otp ?? "").trim();

	try {
		const raw = await redisClient.get(pendingKey(email));
		if (!raw) {
			return sendError(
				res,
				404,
				"NO_PENDING_SIGNUP",
				"Your sign-up timed out. Please create your account again.",
			);
		}

		const pending = JSON.parse(raw);

		if (nowSeconds() > pending.otpExpiresAt) {
			redisClient.del(pendingKey(email));
			return sendError(res, 410, "OTP_EXPIRED", "This code has expired.");
		}

		if (pending.otp !== otp) {
			pending.attempts += 1;

			if (pending.attempts >= MAX_ATTEMPTS) {
				await redisClient.del(pendingKey(email));
				return sendError(
					res,
					429,
					"TOO_MANY_ATTEMPTS",
					"Too many wrong codes. Please create your account again.",
				);
			}

			const ttl = await redisClient.ttl(pendingKey(email));
			await redisClient.set(pendingKey(email), JSON.stringify(pending), {
				EX: Math.max(ttl, 1),
			});

			return sendError(
				res,
				400,
				"OTP_INVALID",
				"That code isn't right. Try again.",
				{
					attempts_left: MAX_ATTEMPTS - pending.attempts,
				},
			);
		}

		const userExists = await prisma.users.findUnique({ where: { email } });
		if (userExists) {
			await redisClient.del(pendingKey(email));
			return sendError(res, 409, "EMAIL_TAKEN", "Email already registered!");
		}

		const user = await prisma.users.create({
			data: {
				name: pending.name,
				email: pending.email,
				password: pending.password,
			},
		});

		const refresh_token = generateRefreshToken(user);
		await prisma.users.update({
			where: { user_id: user.user_id },
			data: { refresh_token: refresh_token },
		});

		user.password = undefined; // Remove password from user object before sending response
		user.refresh_token = refresh_token; // Add refresh token to user object for response
		user.isNewUser = true; // Add isNewUser flag to user object for response

		await redisClient.del(pendingKey(email));

		return sendSuccess(
			res,
			201,
			"Email verified successfully.",
			issueSession(user),
		);
	} catch (error) {
		console.error("Error verifying email:", error);
		return sendError(res, 500, "INTERNAL", "Internal Server Error");
	}
};

const refreshOTP = async (req, res) => {
	const email = normalizeEmail(req.body?.email);

	try {
		const raw = await redisClient.get(pendingKey(email));
		if (!raw) {
			return sendError(
				res,
				404,
				"NO_PENDING_SIGNUP",
				"Your sign-up timed out. Please create your account again.",
			);
		}

		const pending = JSON.parse(raw);
		const waitSeconds =
			pending.lastSentAt + RESEND_COOLDOWN_SECONDS - nowSeconds();
		if (waitSeconds > 0) {
			return sendError(
				res,
				429,
				"RESEND_TOO_SOON",
				`Please wait ${waitSeconds}s before requesting a new code.`,
				{ resend_available_in: waitSeconds },
			);
		}

		const otp = generateOTP();
		await sendOtpEmail(email, otp);
		await savePending(email, {
			...pending,
			otp,
			otpExpiresAt: nowSeconds() + OTP_TTL_SECONDS,
			lastSentAt: nowSeconds(),
			attempts: 0,
		});

		return sendSuccess(
			res,
			200,
			"New verification code sent successfully.",
			otpTiming(email),
		);
	} catch (error) {
		console.error("Error refreshing OTP:", error);
		return sendError(res, 500, "INTERNAL", "Internal Server Error");
	}
};

const signInWithGoogle = async (req, res) => {
	try {
		const { id_token } = req.body ?? {};

		if (typeof id_token !== "string" || !id_token.trim()) {
			return res.status(400).json({
				message: "Google ID Token is required",
				data: null,
			});
		}

		const ticket = await googleClient.verifyIdToken({
			idToken: id_token,
			audience: process.env.GOOGLE_WEB_CLIENT_ID,
		});

		const payload = ticket.getPayload();

		if (!payload?.sub || !payload?.email || payload.email_verified !== true) {
			return res.status(401).json({
				message: "Invalid Google account information",
				data: null,
			});
		}

		const { sub, email, name, picture } = payload;
		let user = await prisma.users.findUnique({
			where: { email: email },
		});

		let isNewUser = false;
		if (!user) {
			user = await prisma.users.create({
				data: {
					name: name?.trim() || email.split("@")[0],
					email,
					picture: picture ?? null,
					googleSub: sub,
					refresh_token: null,
				},
			});

			const refresh_token = generateRefreshToken(user);
			await prisma.users.update({
				where: { user_id: user.user_id },
				data: { refresh_token: refresh_token },
			});

			user.refresh_token = refresh_token; // Add refresh token to user object for response
			isNewUser = true;
		} else {
			await prisma.users.update({
				where: { email: email },
				data: { googleSub: sub, picture: picture ?? null },
			});
		}

		user.password = undefined; // Remove password from user object before sending response
		user.isNewUser = isNewUser; // Add isNewUser flag to user object for response
		console.log(user);
		return sendSuccess(
			res,
			isNewUser ? 201 : 200,
			isNewUser ? "Google registration successful" : "Google login successful",
			issueSession(user),
		);
	} catch (error) {
		console.error("Google Auth Error:", error);

		return res.status(500).json({
			message: "Google authentication failed",
			data: null,
		});
	}
};

const refreshToken = async (req, res) => {
	try {
		const header = req.headers.authorization ?? "";
		const refresh_token = header.startsWith("Bearer ") ? header.slice(7) : null;

		if (!refresh_token) {
			return res.status(400).json({
				status: 400,
				message: "Refresh token is required",
			});
		}

		const user = await prisma.users.findUnique({
			where: { refresh_token: refresh_token },
		});

		if (!user) {
			return res.status(401).json({
				status: 401,
				message: "Invalid refresh token",
			});
		}

		const newAccessToken = generateAccessToken({
			user_id: user.user_id,
			name: user.name,
			email: user.email,
			picture: user.picture,
		});

		return res.status(200).json({
			status: 200,
			message: "Access token refreshed successfully",
			data: {
				access_token: newAccessToken,
			},
		});
	} catch (error) {
		if (error.name === "TokenExpiredError") {
			return res.status(401).json({
				status: 401,
				message: "Refresh token has expired",
			});
		}

		if (error.name === "JsonWebTokenError") {
			return res.status(401).json({
				status: 401,
				message: "Invalid refresh token",
			});
		}

		console.error("Error refreshing token:", error);
		return res.status(500).json({
			status: 500,
			message: "Internal Server Error",
		});
	}
};

module.exports = {
	login,
	register,
	verifyEmail,
	refreshOTP,
	signInWithGoogle,
	refreshToken,
};
