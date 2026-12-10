
const authorizeAdmin = (req, res, next) => {
  const role = (req.user?.role || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");

  if (!["ADMIN", "SUPER_ADMIN"].includes(role)) {
    return res.status(403).json({
      success: false,
      message: "Only Admin or Super Admin can perform this action."
    });
  }

  next();
};

module.exports = authorizeAdmin;
