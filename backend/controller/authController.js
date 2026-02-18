const User = require("../model/userModel");
const sendEmail = require("../utils/email");
const AppError = require("../utils/appError");
const generateOtp = require("../utils/generateOtp");
const catchAsync = require("../utils/catchAsync");
const jwt = require("jsonwebtoken");

const signToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });
};

const createSendToken = (user, statusCode, res, message) => {
  const token = signToken(user._id);

  const cookieOptions = {
    expires: new Date(
      Date.now() + process.env.JWT_COOKIE_EXPIRES_IN * 24 * 60 * 60 * 1000
    ),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production", //only secure in production
    sameSite: process.env.NODE_ENV === "production" ? "none" : "Lax",
  };

  res.cookie("token", token, cookieOptions);

  user.password = undefined;
  user.passwordConfirm = undefined;
  user.otp = undefined;

  res.status(statusCode).json({
    status: "success",
    message,
    token,
    data: {
      user,
    },
  });
};

exports.signup = catchAsync(async (req, res, next) => {
  const { email, password, passwordConfirm, username } = req.body;

  const existingUser = await User.findOne({ email });

  if (existingUser) return next(new AppError("Email already exists!", 400));

  const otp = generateOtp();
  const otpExpires = Date.now() + 24 * 60 * 60 * 1000;
  const newUser = await User.create({
    username,
    email,
    password,
    passwordConfirm,
    otp,
    otpExpires,
  });

  try {
    await sendEmail({
      email: newUser.email,
      subject: "OTP for email verification",
      html: `<h1>Your OTP is : ${otp}</h1>`,
    });
    createSendToken(newUser, 200, res, "Registration Sucessful");
  } catch (error) {
    console.error("EMAIL SENDING ERROR:", error);

    // SENIOR DEV FIX: In Development, if email fails, don't block the user.
    // Just log the OTP to the console so they can verify.
    if (process.env.NODE_ENV === "development") {
      console.log("----------------------------------------------------");
      console.log("⚠️ EMAIL FAILED (Dev Mode Bypass) ⚠️");
      console.log(`🔐 YOUR OTP IS: ${otp}`);
      console.log("----------------------------------------------------");
      return createSendToken(newUser, 201, res, "Registration Successful (OTP in Console)");
    }

    await User.findByIdAndDelete(newUser.id);
    return next(
      new AppError("There is an error in sending email, Try Again!", 500)
    );
  }
});

exports.verifyAccount = catchAsync(async (req, res, next) => {
  const { otp } = req.body;
  if (!otp) {
    return next(new AppError("Otp is missing", 400));
  }

  const user = req.user;

  if (user.otp !== otp) {
    return next(new AppError("Invalid OTP", 400));
  }

  if (Date.now() > user.otpExpires) {
    return next(new AppError("Otp has expired,Please request new otp", 400));
  }

  user.isVerified = true;
  user.otp = undefined;
  user.otp = undefined;

  await user.save({ validateBeforeSave: false });

  createSendToken(user, 200, res, "Email has been verified");
});

exports.resendOTP = catchAsync(async (req, res, next) => {
  const { email } = req.user;

  if (!email) {
    return next(new AppError("Email is required to resend otp1!", 400));
  }

  const user = await User.findOne({ email });
  if (!user) {
    return next(new AppError("User not Found", 404));
  }

  if (user.isVerified) {
    return next(new AppError("This account is already verified", 400));
  }

  const newOTP = generateOtp();
  user.otp = newOTP;
  user.otpExpires = Date.now() + 24 * 60 * 60 * 1000;
  await user.save({ validateBeforeSave: false });

  try {
    await sendEmail({
      email: user.email,
      subject: "Resend otp for email verification",
      html: `<h1>Your New otp is : ${newOTP}</h1>`,
    });

    res.status(200).json({
      status: "success",
      message: "A  new otp has sent to your email",
    });
  } catch (error) {
    console.error("EMAIL SENDING ERROR:", error);

    // SENIOR DEV FIX: In Development, if email fails, bypass and log OTP.
    if (process.env.NODE_ENV === "development") {
      console.log("----------------------------------------------------");
      console.log("⚠️ EMAIL FAILED (Dev Mode Bypass) ⚠️");
      console.log(`🔐 NEW OTP IS: ${newOTP}`);
      console.log("----------------------------------------------------");
      return res.status(200).json({
        status: "success",
        message: "A new otp has sent to your email (Check Console for Dev Bypass)",
      });
    }

    user.otp = undefined;
    user.otpExpires = undefined;
    await user.save({ validateBeforeSave: false });
    return next(
      new AppError("There is an error sending the email! Please try again", 500)
    );
  }
});

exports.login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError("Please provide email and password", 400));
  }

  const user = await User.findOne({ email }).select("+password");

  if (!user || !(await user.correctPassword(password, user.password))) {
    return next(new AppError("Incorrect Email or Password", 401));
  }

  createSendToken(user, 200, res, "Login Successful");
});

exports.logout = catchAsync(async (req, res, next) => {
  res.cookie("token", "loggedout", {
    expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });

  res.status(200).json({
    status: "success",
    message: "Logged out sucessfully",
  });
});

exports.forgetPassword = catchAsync(async (req, res, next) => {
  const { email } = req.body;
  const user = await User.findOne({ email });

  if (!user) {
    return next(new AppError("No user found!", 404));
  }

  const otp = generateOtp();

  user.resetPasswordOTP = otp;
  user.resetPasswordOTPExpires = Date.now() + 300000; //5 minutes

  await user.save({ validateBeforeSave: false });

  try {
    await sendEmail({
      email: user.email,
      subject: "Your password Reset OTP (valid for 5mins)",
      html: `<h1>Your password reset OTP : ${otp}</h1>`,
    });

    res.status(200).json({
      status: "success",
      message: "Password reset otp is send to your email",
    });
  } catch (error) {
    console.error("EMAIL SENDING ERROR:", error);

    // SENIOR DEV FIX: In Development, if email fails, bypass and log OTP.
    if (process.env.NODE_ENV === "development") {
      console.log("----------------------------------------------------");
      console.log("⚠️ EMAIL FAILED (Dev Mode Bypass) ⚠️");
      console.log(`🔐 RESET PASSWORD OTP IS: ${otp}`);
      console.log("----------------------------------------------------");
      return res.status(200).json({
        status: "success",
        message: "Password reset otp is send to your email (Check Console for Dev Bypass)",
      });
    }

    user.resetPasswordOTP = undefined;
    user.resetPasswordOTPExpires = undefined;
    await user.save({ validateBeforeSave: false });

    return next(
      new AppError(
        "There was an error in sending the email. Please try again later!"
      )
    );
  }
});

exports.resetPassword = catchAsync(async (req, res, next) => {
  const { email, otp, password, passwordConfirm } = req.body;

  const user = await User.findOne({
    email,
    resetPasswordOTP: otp,
    resetPasswordOTPExpires: { $gt: Date.now() },
  });

  if (!user) {
    return next(new AppError("Invalid or expired OTP", 400));
  }

  user.password = password;
  user.passwordConfirm = passwordConfirm;

  user.resetPasswordOTP = undefined;
  user.resetPasswordOTPExpires = undefined;

  await user.save();

  createSendToken(user, 200, res, "Password reset successful");
});
