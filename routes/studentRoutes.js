const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const Student = require('../models/Student');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

const marksValidation = [
  body('marks')
    .optional()
    .isArray()
    .withMessage('Marks must be an array of { subject, score } objects'),
  body('marks.*.subject')
    .trim()
    .notEmpty()
    .withMessage('Each mark entry must include a subject name')
    .isLength({ max: 100 })
    .withMessage('Subject name cannot exceed 100 characters'),
  body('marks.*.score')
    .isFloat({ min: 0, max: 100 })
    .withMessage('Each mark score must be a number between 0 and 100')
    .toFloat(),
];

const createStudentValidation = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Student name is required')
    .isLength({ min: 2, max: 120 })
    .withMessage('Student name must be between 2 and 120 characters'),
  body('rollNumber')
    .trim()
    .notEmpty()
    .withMessage('Roll number is required')
    .isLength({ max: 50 })
    .withMessage('Roll number cannot exceed 50 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  ...marksValidation,
  body('enrolledAt')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('enrolledAt must be a valid ISO 8601 date')
    .toDate(),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
    .toBoolean(),
];

const replaceStudentValidation = [
  param('id').isMongoId().withMessage('Invalid student ID format'),
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Student name is required')
    .isLength({ min: 2, max: 120 })
    .withMessage('Student name must be between 2 and 120 characters'),
  body('rollNumber')
    .trim()
    .notEmpty()
    .withMessage('Roll number is required')
    .isLength({ max: 50 })
    .withMessage('Roll number cannot exceed 50 characters'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('marks')
    .optional()
    .isArray()
    .withMessage('Marks must be an array of { subject, score } objects'),
  body('marks.*.subject')
    .trim()
    .notEmpty()
    .withMessage('Each mark entry must include a subject name')
    .isLength({ max: 100 })
    .withMessage('Subject name cannot exceed 100 characters'),
  body('marks.*.score')
    .isFloat({ min: 0, max: 100 })
    .withMessage('Each mark score must be a number between 0 and 100')
    .toFloat(),
  body('enrolledAt')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('enrolledAt must be a valid ISO 8601 date')
    .toDate(),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
    .toBoolean(),
];

const patchStudentValidation = [
  param('id').isMongoId().withMessage('Invalid student ID format'),
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Student name cannot be empty')
    .isLength({ min: 2, max: 120 })
    .withMessage('Student name must be between 2 and 120 characters'),
  body('rollNumber')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Roll number cannot be empty')
    .isLength({ max: 50 })
    .withMessage('Roll number cannot exceed 50 characters'),
  body('email')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Email cannot be empty')
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  ...marksValidation,
  body('enrolledAt')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('enrolledAt must be a valid ISO 8601 date')
    .toDate(),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean')
    .toBoolean(),
];

const resolveSortStage = (sortParam = '-enrolledAt', orderParam) => {
  const normalizedOrder =
    orderParam === 'asc' ? 1 : orderParam === 'desc' ? -1 : null;

  switch (sortParam) {
    case 'marks':
    case 'marks:asc':
    case 'marks_asc':
      return { averageScore: normalizedOrder ?? 1, totalMarks: normalizedOrder ?? 1, name: 1 };
    case '-marks':
    case 'marks:desc':
    case 'marks_desc':
      return { averageScore: -1, totalMarks: -1, name: 1 };
    case 'name':
      return { name: normalizedOrder ?? 1 };
    case '-name':
      return { name: -1 };
    case 'enrolledAt':
      return { enrolledAt: normalizedOrder ?? 1 };
    case '-enrolledAt':
    default:
      return { enrolledAt: -1, createdAt: -1 };
  }
};

/**
 * GET /api/students
 * Fetch paginated students with name search, active status filter, and sorting (including by marks).
 */
router.get(
  '/',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer')
      .toInt(),
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be an integer between 1 and 100')
      .toInt(),
    query('search').optional().isString().trim(),
    query('sort').optional().isString().trim(),
    query('order').optional().isIn(['asc', 'desc']).withMessage('Order must be asc or desc'),
    query('isActive')
      .optional()
      .isIn(['true', 'false'])
      .withMessage('isActive filter must be true or false'),
  ],
  async (req, res, next) => {
    try {
      if (!handleValidation(req, res)) return;

      const page = req.query.page || 1;
      const limit = req.query.limit || 10;
      const skip = (page - 1) * limit;
      const search = req.query.search || '';
      const sortParam = req.query.sort || '-enrolledAt';
      const orderParam = req.query.order;

      const matchStage = {};
      if (search) {
        matchStage.name = { $regex: escapeRegex(search), $options: 'i' };
      }
      if (req.query.isActive === 'true') {
        matchStage.isActive = true;
      } else if (req.query.isActive === 'false') {
        matchStage.isActive = false;
      }

      const sortStage = resolveSortStage(sortParam, orderParam);

      const pipeline = [
        { $match: matchStage },
        {
          $addFields: {
            averageScore: {
              $round: [{ $ifNull: [{ $avg: '$marks.score' }, 0] }, 2],
            },
            totalMarks: {
              $ifNull: [{ $sum: '$marks.score' }, 0],
            },
          },
        },
        { $sort: sortStage },
        {
          $facet: {
            metadata: [{ $count: 'totalCount' }],
            data: [{ $skip: skip }, { $limit: limit }],
          },
        },
      ];

      const [aggregateResult, totalStudents, activeStudents] = await Promise.all([
        Student.aggregate(pipeline),
        Student.countDocuments({}),
        Student.countDocuments({ isActive: true }),
      ]);

      const totalCount = aggregateResult[0]?.metadata[0]?.totalCount || 0;
      const totalPages = Math.max(1, Math.ceil(totalCount / limit));
      const students = (aggregateResult[0]?.data || []).map((doc) => ({
        ...doc,
        id: doc._id,
      }));

      res.status(200).json({
        success: true,
        data: students,
        totalCount,
        currentPage: page,
        limit,
        totalPages,
        stats: {
          totalStudents,
          activeStudents,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/students/:id
 * Fetch a single student by MongoDB ObjectId.
 */
router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid student ID format')],
  async (req, res, next) => {
    try {
      if (!handleValidation(req, res)) return;

      const student = await Student.findById(req.params.id);
      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found.',
        });
      }

      res.status(200).json({
        success: true,
        data: student,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/students
 * Create a new student record (Protected).
 */
router.post('/', protect, createStudentValidation, async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const { name, rollNumber, email, marks, enrolledAt, isActive } = req.body;
    const student = await Student.create({
      name,
      rollNumber,
      email,
      marks: marks ?? [],
      ...(enrolledAt ? { enrolledAt } : {}),
      ...(typeof isActive === 'boolean' ? { isActive } : {}),
    });

    res.status(201).json({
      success: true,
      message: 'Student created successfully.',
      data: student,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/students/:id
 * Replace an existing student record completely (Protected).
 */
router.put('/:id', protect, replaceStudentValidation, async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.',
      });
    }

    const { name, rollNumber, email, marks, enrolledAt, isActive } = req.body;
    student.name = name;
    student.rollNumber = rollNumber;
    student.email = email;
    student.marks = marks ?? [];
    student.isActive = typeof isActive === 'boolean' ? isActive : true;
    student.enrolledAt = enrolledAt || new Date();

    const updatedStudent = await student.save();

    res.status(200).json({
      success: true,
      message: 'Student replaced successfully.',
      data: updatedStudent,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/students/:id
 * Partially update an existing student record (Protected).
 */
router.patch('/:id', protect, patchStudentValidation, async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const allowedFields = ['name', 'rollNumber', 'email', 'marks', 'enrolledAt', 'isActive'];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field) && req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one valid field must be provided for update.',
      });
    }

    const updatedStudent = await Student.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedStudent) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.',
      });
    }

    res.status(200).json({
      success: true,
      message: 'Student updated successfully.',
      data: updatedStudent,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/students/:id
 * Delete a student record (Protected). Returns 204 No Content.
 */
router.delete(
  '/:id',
  protect,
  [param('id').isMongoId().withMessage('Invalid student ID format')],
  async (req, res, next) => {
    try {
      if (!handleValidation(req, res)) return;

      const deleted = await Student.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'Student not found.',
        });
      }

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
