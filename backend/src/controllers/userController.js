const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcryptjs');

// Get all users (Admin / Super Admin only)
exports.getAllUsers = async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { organizationId: req.organizationId },
      include: {
        admin: { select: { id: true, name: true } }
      },
      orderBy: { name: 'asc' }
    });

    // Fetch the SuperAdmin for this organization
    const superAdmin = await prisma.superAdmin.findFirst({
      where: { organizationId: req.organizationId }
    });

    const cleanUsers = users.map(u => {
      const { password, ...userWithoutPassword } = u;
      return userWithoutPassword;
    });

    
    if (superAdmin) {
      const { password, ...saClean } = superAdmin;
      cleanUsers.unshift({
        ...saClean,
        role: "SUPER_ADMIN",
        admin: null
      });
    }

    res.json(cleanUsers);
  } catch (err) {
    console.error('Get all users error:', err);
    res.status(500).json({ message: err.message });
  }
};

// Update user details (Super Admin only, except status/locking if Admin manages)
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role, status, isLocked, department, category, salesTeamId, adminId,phone, whatsappDailyReminder } = req.body;
    
    const existing = await prisma.user.findFirst({ where: { id, organizationId: req.organizationId } });
    if (!existing) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (name) {
      const existingName = await prisma.user.findFirst({
        where: {
          name: { equals: name.trim(), mode: 'insensitive' },
          id: { not: id },
          organizationId: req.organizationId
        }
      });
      if (existingName) {
        return res.status(400).json({ message: 'User with this name already exists' });
      }
    }

    if (email) {
      const existingEmail = await prisma.user.findFirst({
        where: {
          email: { equals: email.toLowerCase().trim(), mode: 'insensitive' },
          id: { not: id },
          organizationId: req.organizationId
        }
      });
      if (existingEmail) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }
    }

    // Role check: Admins cannot update other users to SUPER_ADMIN, and cannot update SUPER_ADMINs
    if (req.user.role === 'ADMIN' && (role === 'SUPER_ADMIN' || existing.role === 'SUPER_ADMIN')) {
      return res.status(403).json({ message: 'Admins cannot modify Super Admin details or assign Super Admin role' });
    }

    const dataToUpdate = {};
    if (name) dataToUpdate.name = name;
    if (email) dataToUpdate.email = email;
    if (role) dataToUpdate.role = role;
    if (status) dataToUpdate.status = status;
    if (isLocked !== undefined) dataToUpdate.isLocked = isLocked;
    if (department !== undefined) dataToUpdate.department = department;
    if (category !== undefined) dataToUpdate.category = category;
    if (salesTeamId !== undefined) dataToUpdate.salesTeamId = salesTeamId || null;
    if (adminId !== undefined) dataToUpdate.adminId = adminId || null;
if (phone !== undefined) dataToUpdate.phone = phone ? String(phone).trim() : null;
if (whatsappDailyReminder !== undefined) dataToUpdate.whatsappDailyReminder = Boolean(whatsappDailyReminder);
   await prisma.user.updateMany({
  where: {
    id,
    organizationId: req.organizationId
  },
  data: dataToUpdate
});

const updatedUser = await prisma.user.findFirst({
  where: {
    id,
    organizationId: req.organizationId
  },
  include: {
    admin: {
      select: {
        id: true,
        name: true
      }
    }
  }
});

    const { password, ...clean } = updatedUser;
    res.json(clean);
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ message: err.message });
  }
};

// Reset user password (Super Admin or Admin for standard users)
exports.adminResetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long' });
    }

    const user = await prisma.user.findFirst({ where: { id, organizationId: req.organizationId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (req.user.role === 'ADMIN' && user.role === 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Admins cannot reset Super Admin passwords' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
  await prisma.user.updateMany({
  where: {
    id,
    organizationId: req.organizationId
  },
  data: {
    password: hashedPassword
  }
});
    // Invalidate refresh tokens
    await prisma.refreshToken.deleteMany({ where: { userId: id } });

    res.json({ message: 'User password reset successfully' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: err.message });
  }
};

// Delete user (Super Admin only, cannot delete self or another Super Admin)
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (id === req.user.id) {
      return res.status(400).json({ message: 'You cannot delete yourself' });
    }

    const user = await prisma.user.findFirst({ where: { id, organizationId: req.organizationId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Super Admin accounts cannot be deleted' });
    }

    // Set salesTeamId to null on team assignments
  await prisma.salesTeam.updateMany({
  where: {
    leaderId: id,
    organizationId: req.organizationId
  },
  data: {
    leaderId: null
  }
});
await prisma.user.deleteMany({
  where: {
    id,
    organizationId: req.organizationId
  }
});
    res.json({ message: 'User deleted successfully' });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ message: err.message });
  }
};
// Get logged-in user's own WhatsApp reminder settings (works for User, Admin, SuperAdmin)
exports.getMyWhatsAppSettings = async (req, res) => {
  try {
    const isSuperAdmin = String(req.user?.role || '').toUpperCase().replace(/[\s_]+/g, '_') === 'SUPER_ADMIN';

    const record = isSuperAdmin
      ? await prisma.superAdmin.findUnique({
          where: { id: req.user.id },
          select: { id: true, name: true, email: true, phone: true, whatsappDailyReminder: true },
        })
      : await prisma.user.findUnique({
          where: { id: req.user.id },
          select: { id: true, name: true, email: true, phone: true, whatsappDailyReminder: true },
        });

    if (!record) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ success: true, settings: record });
  } catch (err) {
    console.error('Get my WhatsApp settings error:', err);
    res.status(500).json({ message: err.message });
  }
};

// Update logged-in user's own WhatsApp number & daily reminder toggle
exports.updateMyWhatsAppSettings = async (req, res) => {
  try {
    const { phone, whatsappDailyReminder } = req.body;
    const isSuperAdmin = String(req.user?.role || '').toUpperCase().replace(/[\s_]+/g, '_') === 'SUPER_ADMIN';

    const data = {};
    if (phone !== undefined) {
      data.phone = phone && String(phone).trim() ? String(phone).trim() : null;
    }
    if (whatsappDailyReminder !== undefined) {
      data.whatsappDailyReminder = Boolean(whatsappDailyReminder);
    }

    const updated = isSuperAdmin
      ? await prisma.superAdmin.update({
          where: { id: req.user.id },
          data,
          select: { id: true, name: true, email: true, phone: true, whatsappDailyReminder: true },
        })
      : await prisma.user.update({
          where: { id: req.user.id },
          data,
          select: { id: true, name: true, email: true, phone: true, whatsappDailyReminder: true },
        });

    res.json({
      success: true,
      message: 'WhatsApp reminder settings updated successfully',
      settings: updated,
    });
  } catch (err) {
    console.error('Update my WhatsApp settings error:', err);
    res.status(500).json({ message: err.message });
  }
};