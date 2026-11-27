// ==============================================================================
// Super Admin Account Settings Routes
// ==============================================================================

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { body } = require('express-validator');
const { authenticateSuperAdmin } = require('../middleware/auth');
const { handleValidationErrors } = require('../middleware/validate');
const authService = require('../services/authService');
const env = require('../config/env');

const router = express.Router();

// Ensure uploads/avatars directory exists
const uploadDir = path.resolve(__dirname, '../../uploads/avatars');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer storage configuration for avatar uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `avatar-${req.admin.id}-${uniqueSuffix}${ext}`);
  },
});

// File filter: accept only jpeg, png, webp
const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    const err = new Error('Invalid file type. Only JPEG, PNG, and WebP images are allowed.');
    err.code = 'INVALID_FILE_TYPE';
    cb(err, false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB limit
  },
});

/**
 * PUT /api/account/profile
 * Updates Super Admin Name and Email
 */
router.put(
  '/profile',
  authenticateSuperAdmin,
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Name cannot be empty.')
      .isLength({ min: 2, max: 100 })
      .withMessage('Name must be between 2 and 100 characters.'),
    body('email')
      .trim()
      .isEmail()
      .withMessage('A valid email address is required.')
      .normalizeEmail(),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { name, email } = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const result = await authService.updateProfile({
        adminId: req.admin.id,
        name,
        email,
        ipAddress,
        userAgent,
      });

      // Update cookie token with the new email
      res.cookie('final_qms_token', result.token, {
        httpOnly: true,
        secure: env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res.status(200).json({
        success: true,
        message: 'Profile information successfully updated.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/account/avatar
 * Uploads a custom profile picture
 */
router.post(
  '/avatar',
  authenticateSuperAdmin,
  upload.single('avatar'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: 'Please select an image file to upload.',
          code: 'NO_FILE_UPLOADED',
        });
      }

      // Public URL path served by Express static middleware
      const avatarUrl = `/uploads/avatars/${req.file.filename}`;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const updatedAdmin = await authService.updateAvatar({
        adminId: req.admin.id,
        avatarUrl,
        ipAddress,
        userAgent,
      });

      return res.status(200).json({
        success: true,
        message: 'Profile picture successfully uploaded.',
        data: {
          admin: updatedAdmin,
          avatarUrl,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * DELETE /api/account/avatar
 * Removes custom avatar and reverts to initials avatar
 */
router.delete(
  '/avatar',
  authenticateSuperAdmin,
  async (req, res, next) => {
    try {
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const updatedAdmin = await authService.updateAvatar({
        adminId: req.admin.id,
        avatarUrl: null,
        ipAddress,
        userAgent,
      });

      return res.status(200).json({
        success: true,
        message: 'Profile picture removed. Reverted to initials avatar.',
        data: {
          admin: updatedAdmin,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PUT /api/account/password
 * Changes Super Admin Password after verifying current password
 */
router.put(
  '/password',
  authenticateSuperAdmin,
  [
    body('currentPassword')
      .notEmpty()
      .withMessage('Current password is required.'),
    body('newPassword')
      .notEmpty()
      .withMessage('New password is required.')
      .isLength({ min: 8 })
      .withMessage('New password must be at least 8 characters long.')
      .matches(/[A-Z]/)
      .withMessage('New password must contain at least one uppercase letter.')
      .matches(/[0-9]/)
      .withMessage('New password must contain at least one number.')
      .custom((value, { req }) => {
        if (value === req.body.currentPassword) {
          throw new Error('New password must be different from the current password.');
        }
        return true;
      }),
    body('confirmPassword')
      .notEmpty()
      .withMessage('Please confirm your new password.')
      .custom((value, { req }) => {
        if (value !== req.body.newPassword) {
          throw new Error('New passwords do not match.');
        }
        return true;
      }),
  ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const result = await authService.changePassword({
        adminId: req.admin.id,
        currentPassword,
        newPassword,
        ipAddress,
        userAgent,
      });

      // Update cookie with fresh token
      res.cookie('final_qms_token', result.token, {
        httpOnly: true,
        secure: env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return res.status(200).json({
        success: true,
        message: 'Password changed successfully.',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
