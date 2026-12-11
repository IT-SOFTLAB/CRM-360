const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { Client } = require("@microsoft/microsoft-graph-client");
require("isomorphic-fetch");
const { sendMail } = require("../services/mailService");
const prisma = require("../config/prisma");
const {
  getAuthUrl,
  getTokenFromCode
} = require("../services/graphService");
const JWT_SECRET = process.env.JWT_SECRET || 'mysecretkey';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'myrefreshsecretkey';
const {
  checkLicenseAvailability,
} = require("../services/licenseService");
const validatePassword = require("../utils/passwordValidator");

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password required"
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // First check normal CRM User
    let user = await prisma.user.findUnique({
      where: {
        email: normalizedEmail
      }
    });

    // If not found in User table, check SuperAdmin table
    if (!user) {
      const superAdmin = await prisma.superAdmin.findUnique({
        where: {
          email: normalizedEmail
        }
      });

      if (!superAdmin) {
        return res.status(401).json({
          message: "Invalid email or password"
        });
      }

      // Check SuperAdmin password
      const isMatch = await bcrypt.compare(
        password,
        superAdmin.password
      );

      if (!isMatch) {
        return res.status(401).json({
          message: "Invalid email or password"
        });
      }

      // Check SuperAdmin status
      if (superAdmin.status === "Inactive") {
        return res.status(403).json({
          message: "Your account is deactivated"
        });
      }

      // Create access token for SuperAdmin
      const accessToken = jwt.sign(
        {
          userId: superAdmin.id,
          email: superAdmin.email,
          role: "SUPER_ADMIN",
          organizationId: superAdmin.organizationId
        },
        JWT_SECRET,
        {
          expiresIn: "15m"
        }
      );

      // Create refresh token
      const refreshToken = jwt.sign(
        {
          userId: superAdmin.id
        },
        JWT_REFRESH_SECRET,
        {
          expiresIn: "7d"
        }
      );

      // Save refresh token
      const isProduction = process.env.NODE_ENV === "production";
      res.cookie("crm_accessToken", accessToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "None" : "Lax",
        path: "/",
        maxAge: 15 * 60 * 1000,
      });

      res.cookie("crm_refreshToken", refreshToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "None" : "Lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res.json({
        user: {
          id: superAdmin.id,
          name: superAdmin.name,
          email: superAdmin.email,
          role: "SUPER_ADMIN",
          organizationId: superAdmin.organizationId,
          status: superAdmin.status,
          phone: superAdmin.phone || null,
          whatsappDailyReminder: superAdmin.whatsappDailyReminder ?? true
        },
        accessToken,
        token: accessToken,
        refreshToken,
        organizationId: superAdmin.organizationId
      });
    }

    // -----------------------------
    // NORMAL CRM USER LOGIN
    // -----------------------------

    const isMatch = await bcrypt.compare(
      password,
      user.password
    );


    
    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    if (user.status === "Inactive") {
      return res.status(403).json({
        message: "Your account is deactivated"
      });
    }

    if (user.isLocked) {
      return res.status(403).json({
        message: "Your account is locked"
      });
    }

    const accessToken = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId
      },
      JWT_SECRET,
      {
        expiresIn: "15m"
      }
    );

    const refreshToken = jwt.sign(
      {
        userId: user.id
      },
      JWT_REFRESH_SECRET,
      {
        expiresIn: "7d"
      }
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt
      }
    });

    const isProduction = process.env.NODE_ENV === "production";

    res.cookie("crm_accessToken", accessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "None" : "Lax",
      path: "/",
      maxAge: 15 * 60 * 1000,
    });

    res.cookie("crm_refreshToken", refreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "None" : "Lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const { password: _, ...userWithoutPassword } = user;

    return res.json({
      user: userWithoutPassword,
      accessToken,
      token: accessToken,
      refreshToken,
      organizationId: user.organizationId
    });

  } catch (err) {
    console.error("Login error:", err);

    return res.status(500).json({
      message: err.message
    });
  }
};


exports.refresh = async (req, res) => {
  try {
    let token = req.cookies
      ? req.cookies.crm_refreshToken
      : null;
    if (!token && req.body) {
      token = req.body.refreshToken;
    }

    if (!token) {
      return res.status(401).json({ message: 'Refresh token required' });
    }

    // 1. Decode refresh token to check user ID
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET);

    // 2. Check if token belongs to SuperAdmin
    const superAdmin = await prisma.superAdmin.findUnique({ where: { id: decoded.userId } });

    if (superAdmin) {
      if (superAdmin.status === 'Inactive') {
        return res.status(403).json({ message: 'Account deactivated' });
      }

      const nextAccessToken = jwt.sign(
        {
          userId: superAdmin.id,
          email: superAdmin.email,
          role: 'SUPER_ADMIN',
          organizationId: superAdmin.organizationId
        },
        JWT_SECRET,
        { expiresIn: '15m' }
      );

      const nextRefreshToken = jwt.sign(
        { userId: superAdmin.id },
        JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
      );

      const isProduction = process.env.NODE_ENV === 'production';
      res.cookie('crm_accessToken', nextAccessToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'None' : 'lax',
        maxAge: 15 * 60 * 1000
      });

      res.cookie('crm_refreshToken', nextRefreshToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'None' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      return res.json({
        accessToken: nextAccessToken,
        token: nextAccessToken,
        refreshToken: nextRefreshToken
      });
    }

    // 3. Otherwise, check normal User in DB
    const dbToken = await prisma.refreshToken.findUnique({ where: { token } });
    if (!dbToken) {
      return res.status(403).json({ message: 'Invalid or reused refresh token' });
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user || user.status === 'Inactive' || user.isLocked) {
      return res.status(401).json({ message: 'User unauthorized' });
    }

    await prisma.refreshToken.delete({ where: { id: dbToken.id } });

    const nextAccessToken = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId
      },
      JWT_SECRET,
      { expiresIn: '15m' }
    );

    const nextRefreshToken = jwt.sign(
      { userId: user.id },
      JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);
    await prisma.refreshToken.create({
      data: {
        token: nextRefreshToken,
        userId: user.id,
        expiresAt
      }
    });

    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('crm_accessToken', nextAccessToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'None' : 'lax',
      maxAge: 15 * 60 * 1000
    });

    res.cookie('crm_refreshToken', nextRefreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'None' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    return res.json({
      accessToken: nextAccessToken,
      token: nextAccessToken,
      refreshToken: nextRefreshToken
    });
  } catch (err) {
    console.error('Refresh error:', err);
    return res.status(401).json({ message: 'Invalid or expired refresh token' });
  }
};


exports.logout = async (req, res) => {
  try {
    let token = req.cookies
      ? req.cookies.crm_refreshToken
      : null;
    if (!token && req.body) {
      token = req.body.refreshToken;
    }

    if (token) {
      await prisma.refreshToken.deleteMany({ where: { token } });
    }

    const isProduction = process.env.NODE_ENV === 'production';
    res.clearCookie("crm_accessToken", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "None" : "lax",
    });

    res.clearCookie("crm_refreshToken", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "None" : "lax",
    });

    // Destroy the express session to disconnect Outlook/email
    if (req.session) {
      req.session.destroy((err) => {
        if (err) {
          console.error("Error destroying session during logout:", err);
        }
      });
    }

    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ message: 'Logout failed' });
  }

};


exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current and new passwords required' });
    }
// Validate new password
const validation = validatePassword(newPassword);

if (!validation.isValid) {
  return res.status(400).json({
    success: false,
    message: "Password validation failed",
    errors: validation.errors
  });
}
    const user = await prisma.user.findUnique({ where: { id: userId } });
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Incorrect current password' });
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedNewPassword }
    });


    await prisma.refreshToken.deleteMany({ where: { userId } });

    res.json({ message: 'Password updated successfully. Please log in again.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ message: err.message });
  }
};



exports.forgotPassword = async (req, res) => {
  try {
    console.log("1. forgotPassword API called");

    const email = req.body.email?.toLowerCase().trim();

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required",
      });
    }

    console.log("2. Checking registered email:", email);

    // Find only an existing registered user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    console.log("3. User lookup completed");

    // If email is not registered, do not generate or send OTP
    if (!user) {
      console.log("4. Email is not registered. OTP not generated.");

      return res.status(400).json({
        success: false,
        message: "This email is not registered with CRM-360.",
      });
    }

    console.log("5. Registered user found:", user.email);

    // Generate OTP only for registered users
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiry = new Date(Date.now() + 10 * 60 * 1000);

    // Save OTP against the registered user
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetOtp: otp,
        resetOtpExpiry: expiry,
      },
    });

    console.log("6. OTP saved in database");

    try {
      console.log("7. Sending OTP to registered email");

      // Always use the email fetched from the database
      await sendMail({
        to: user.email,
        subject: "CRM-360 Password Reset OTP",
        html: `
          <h2>Password Reset</h2>
          <p>Hello ${user.name || "User"},</p>
          <p>Your CRM-360 password reset OTP is:</p>
          <h1>${otp}</h1>
          <p>This OTP is valid for 10 minutes.</p>
          <p>If you did not request this password reset, please ignore this email.</p>
        `,
      });

      console.log("8. OTP sent successfully");

      return res.status(200).json({
        success: true,
        message: "OTP sent successfully to your registered email address.",
      });

    } catch (mailError) {
      console.error("9. Email sending failed:", mailError);

      // Clear OTP if email delivery fails
      await prisma.user.update({
        where: { id: user.id },
        data: {
          resetOtp: null,
          resetOtpExpiry: null,
        },
      });

      throw mailError;
    }

  } catch (err) {
    console.error("10. Forgot password error:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to send OTP. Please try again later.",
    });
  }
};


exports.verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and OTP are required",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        email: email.toLowerCase().trim(),
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (
      user.resetOtp !== otp ||
      !user.resetOtpExpiry ||
      user.resetOtpExpiry < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    res.json({
      success: true,
      message: "OTP verified successfully",
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};


// Reset password using registered email and OTP (Forgot Password)
exports.resetPassword = async (req, res) => {
  try {
    const email = req.body.email?.toLowerCase().trim();
    const otp = String(req.body.otp || "").trim();
    const { newPassword } = req.body;

    // Validate required fields first
    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Email, OTP and new password are required",
      });
    }

    // Validate password strength
    const validation = validatePassword(newPassword);

    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: "Password validation failed",
        errors: validation.errors,
      });
    }

    // Find registered user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid email or OTP",
      });
    }

    // Verify OTP and expiry
    if (
      !user.resetOtp ||
      String(user.resetOtp).trim() !== otp ||
      !user.resetOtpExpiry ||
      new Date(user.resetOtpExpiry) < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password and clear OTP
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetOtp: null,
        resetOtpExpiry: null,
      },
    });

    // Logout user from all devices
    await prisma.refreshToken.deleteMany({
      where: { userId: user.id },
    });

    return res.status(200).json({
      success: true,
      message: "Password reset successful",
    });

  } catch (err) {
    console.error("Forgot password reset error:", err);

    return res.status(500).json({
      success: false,
      message: "Unable to reset password. Please try again.",
    });
  }
};

exports.inviteUser = async (req, res) => {
  try {
    const {
      name,
      email,
      role,
      salesTeamId,
      password,
      adminId,
      phone,
      whatsappDailyReminder
    } = req.body;

    const inviter = req.user;
    const organizationId = inviter.organizationId;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: "Organization ID is missing"
      });
    }

    if (!name || !email || !role || !password) {
      return res.status(400).json({
        message: "Name, email, role, and password are required"
      });
    }

// Validate password strength
const validation = validatePassword(password);

if (!validation.isValid) {
  return res.status(400).json({
    success: false,
    message: "Password validation failed",
    errors: validation.errors
  });
}

    const inviterRole = (inviter.role || "")
      .toUpperCase()
      .replace(/[\s_]+/g, "_");

    const targetRole = (role || "")
      .toUpperCase()
      .replace(/[\s_]+/g, "_");

    if (inviterRole === "ADMIN" && targetRole === "ADMIN") {
      return res.status(403).json({
        message: "Admins cannot create other Admin accounts"
      });
    }

    // Determine assigned adminId
    let assignedAdminId = null;

    if (inviterRole === "ADMIN") {
      assignedAdminId = inviter.id;
    } else if (inviterRole === "SUPER_ADMIN") {
      assignedAdminId = adminId || null;
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check duplicate name inside same organization
    const existingName = await prisma.user.findFirst({
      where: {
        organizationId,
        name: {
          equals: name.trim(),
          mode: "insensitive"
        }
      }
    });

    if (existingName) {
      return res.status(400).json({
        message: "User with this name already exists"
      });
    }

    // Check duplicate email
    const existing = await prisma.user.findUnique({
      where: {
        email: normalizedEmail
      }
    });

    if (existing) {
      return res.status(400).json({
        message: "User with this email already exists"
      });
    }

    // CHECK LICENSE
    const license = await checkLicenseAvailability(organizationId);

    if (!license.allowed) {
      return res.status(403).json({
        success: false,
        message: license.message,
        licenseCount: license.licenseCount,
        usedLicenses: license.usedLicenses,
        availableLicenses: license.availableLicenses
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        role,
        organizationId,
        salesTeamId: salesTeamId || null,
        password: hashedPassword,
        status: "Active",
        invitationToken: null,
        invitationExpires: null,
        adminId: assignedAdminId,
        phone: phone ? String(phone).trim() : null,
        whatsappDailyReminder: whatsappDailyReminder !== undefined ? Boolean(whatsappDailyReminder) : true
      }
    });

    res.status(201).json({
      success: true,
      message: "User created successfully",
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        organizationId: newUser.organizationId,
        phone: newUser.phone,
        whatsappDailyReminder: newUser.whatsappDailyReminder
      },
      license: {
        licenseCount: license.licenseCount,
        usedLicenses: license.usedLicenses + 1,
        availableLicenses: license.availableLicenses - 1
      }
    });

  } catch (err) {
    console.error("Create user error:", err);

    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};


exports.acceptInvitation = async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) {
      return res.status(400).json({ message: 'Token and password required' });
    }

// Validate password strength
const validation = validatePassword(password);

if (!validation.isValid) {
  return res.status(400).json({
    success: false,
    message: "Password validation failed",
    errors: validation.errors
  });
}

    const user = await prisma.user.findUnique({ where: { invitationToken: token } });
    if (!user) {
      return res.status(400).json({ message: 'Invalid invitation token' });
    }

    if (new Date() > user.invitationExpires) {
      return res.status(400).json({ message: 'Invitation token has expired' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        status: 'Active',
        invitationToken: null,
        invitationExpires: null
      }
    });

    res.json({ message: 'Account activated successfully. You can now log in.' });
  } catch (err) {
    console.error('Accept invitation error:', err);
    res.status(500).json({ message: err.message });
  }
};


exports.outlookCallback = async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Authorization code is missing"
      });
    }

    let parsedState = {};
    let redirectPage = "emails";

    if (state) {
      try {
        parsedState = JSON.parse(state);

        if (parsedState.redirect) {
          redirectPage = parsedState.redirect;
        }
      } catch (error) {
        console.error(
          "Failed to parse Outlook OAuth state:",
          error.message
        );
      }
    }

    const userId =
      parsedState.userId ||
      req.session?.oauthUserId;

    const organizationId =
      parsedState.organizationId ||
      req.session?.oauthOrganizationId;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is missing from Outlook authentication"
      });
    }

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: "Organization ID is missing from Outlook authentication"
      });
    }

    // Exchange authorization code using THIS organization's credentials
    const token = await getTokenFromCode(
      code,
      organizationId
    );

    // Create Graph client
    const client = Client.init({
      authProvider: (done) => {
        done(null, token.accessToken);
      }
    });

    // Get connected Outlook account
    const me = await client.api("/me").get();

    const outlookEmail =
      me.mail || me.userPrincipalName;

    // Save Outlook tokens to this user
    await prisma.user.update({
      where: {
        id: userId
      },
      data: {
        outlookAccessToken: token.accessToken,
        outlookRefreshToken: token.refreshToken,
        outlookEmail
      }
    });

    // Optional session storage
    if (req.session) {
      req.session.outlook = {
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        email: outlookEmail
      };

      delete req.session.oauthRedirect;
      delete req.session.oauthUserId;
      delete req.session.oauthOrganizationId;
    }

    console.log(
      `Outlook connected: ${outlookEmail} for organization: ${organizationId}`
    );

    const frontendUrl =
      process.env.FRONTEND_URL ||
      "http://localhost:3000";

    const redirectUrl =
      `${frontendUrl}/${redirectPage}?connected=true`;

    if (req.session) {
      return req.session.save((err) => {
        if (err) {
          console.error(
            "Session save failed:",
            err
          );
        }

        return res.redirect(redirectUrl);
      });
    }

    return res.redirect(redirectUrl);

  } catch (err) {
    console.error(
      "Outlook OAuth callback error:",
      err
    );

    return res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.outlookLogin = async (req, res) => {
  try {
    const redirect = req.query.redirect || "emails";

    const userId = req.user?.id;
    const organizationId = req.user?.organizationId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication failed"
      });
    }

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: "Organization ID is missing"
      });
    }

    if (req.session) {
      req.session.oauthRedirect = redirect;
      req.session.oauthUserId = userId;
      req.session.oauthOrganizationId = organizationId;
    }

    const state = JSON.stringify({
      userId,
      organizationId,
      redirect
    });

    const url = await getAuthUrl(
      organizationId,
      state
    );

    return res.redirect(url);

  } catch (err) {
    console.error("Outlook login error:", err);

    return res.status(500).json({
      success: false,
      message: err.message
    });
  }
};