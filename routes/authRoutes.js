const express = require('express');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const generateAccessToken = (user) => {
  return jwt.sign(
    { id: user._id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const generateRefreshToken = (user) => {
  const refreshSecret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
  return jwt.sign(
    { id: user._id, type: 'refresh' },
    refreshSecret,
    { expiresIn: '30d' }
  );
};

const formatUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const handleValidation = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: errors
        .array()
        .map((e) => e.msg)
        .join('; '),
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
    return false;
  }
  return true;
};

/**
 * POST /api/auth/register
 * Register a new user with bcrypt-hashed password and return 7-day JWT.
 */
router.post(
  '/register',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Name is required')
      .isLength({ min: 2, max: 100 })
      .withMessage('Name must be between 2 and 100 characters'),
    body('email')
      .trim()
      .notEmpty()
      .withMessage('Email is required')
      .isEmail()
      .withMessage('Please provide a valid email address')
      .normalizeEmail({ gmail_remove_dots: false }),
    body('password')
      .notEmpty()
      .withMessage('Password is required')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters long'),
  ],
  async (req, res, next) => {
    try {
      if (!handleValidation(req, res)) return;

      const { name, email, password } = req.body;
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'An account with this email already exists.',
        });
      }

      const user = await User.create({ name, email, password });
      const token = generateAccessToken(user);
      const refreshToken = generateRefreshToken(user);

      res.status(201).json({
        success: true,
        message: 'User registered successfully.',
        token,
        refreshToken,
        user: formatUser(user),
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/auth/login
 * Authenticate user and return 7-day JWT access token + refresh token.
 */
router.post(
  '/login',
  [
    body('email')
      .trim()
      .notEmpty()
      .withMessage('Email is required')
      .isEmail()
      .withMessage('Please provide a valid email address')
      .normalizeEmail({ gmail_remove_dots: false }),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req, res, next) => {
    try {
      if (!handleValidation(req, res)) return;

      const { email, password } = req.body;
      const user = await User.findOne({ email }).select('+password');
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password.',
        });
      }

      const token = generateAccessToken(user);
      const refreshToken = generateRefreshToken(user);

      res.status(200).json({
        success: true,
        message: 'Login successful.',
        token,
        refreshToken,
        user: formatUser(user),
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/auth/refresh
 * Refresh an existing valid refresh token (or Bearer token) and issue a new 7-day JWT.
 */
router.post('/refresh', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    const incomingToken = req.body?.refreshToken || req.body?.token || bearerToken;

    if (!incomingToken || typeof incomingToken !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Refresh token is required.',
      });
    }

    const refreshSecret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    let decoded;
    try {
      decoded = jwt.verify(incomingToken, refreshSecret);
    } catch (_err) {
      try {
        decoded = jwt.verify(incomingToken, process.env.JWT_SECRET);
      } catch (verifyErr) {
        return res.status(401).json({
          success: false,
          message:
            verifyErr.name === 'TokenExpiredError'
              ? 'Refresh token has expired. Please log in again.'
              : 'Invalid refresh token.',
        });
      }
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User belonging to this token no longer exists.',
      });
    }

    const token = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    res.status(200).json({
      success: true,
      message: 'Token refreshed successfully.',
      token,
      refreshToken,
      user: formatUser(user),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/auth/me
 * Return the authenticated user's profile.
 */
router.get('/me', protect, (req, res) => {
  res.status(200).json({
    success: true,
    user: formatUser(req.user),
  });
});

module.exports = router;
