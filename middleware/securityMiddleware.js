const xss = require('xss');

const XSS_OPTIONS = {
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively sanitizes user input against NoSQL operator injection (keys starting
 * with '$' or containing '.') and stored/reflected XSS payloads using js-xss.
 */
const sanitizeValue = (value, keyName = '') => {
  if (typeof value === 'string') {
    if (keyName === 'password' || keyName === 'refreshToken' || keyName === 'token') {
      return value;
    }
    return xss(value, XSS_OPTIONS);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, keyName));
  }

  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const sanitized = {};
    for (const [key, val] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      sanitized[key] = sanitizeValue(val, key);
    }
    return sanitized;
  }

  return value;
};

const sanitizeInputs = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }

  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = sanitizeValue(req.query);
    // Express 5 defines req.query as a getter; redefine on instance so handlers & validators see sanitized query.
    Object.defineProperty(req, 'query', {
      value: sanitizedQuery,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  }

  next();
};

module.exports = { sanitizeInputs, sanitizeValue };
