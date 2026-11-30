const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parsePositiveInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return parsed > 0 ? parsed : null;
  }
  return null;
}

function parseNonNegativeInt(value) {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number.parseInt(value.trim(), 10);
    return parsed >= 0 ? parsed : null;
  }
  return null;
}

function parseNonNegativeNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Number(num.toFixed(2));
}

function isNonEmptyString(value, minLen = 1, maxLen = 255) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length >= minLen && trimmed.length <= maxLen;
}

function isValidEmail(value) {
  return typeof value === 'string' && value.trim().length <= 120 && EMAIL_REGEX.test(value.trim());
}

/**
 * Middleware para validar que :id sea un entero positivo.
 */
function validateIdParam(req, res, next) {
  const id = parsePositiveInt(req.params.id);
  if (!id) {
    return res.status(400).json({
      ok: false,
      message: 'El parámetro id debe ser un número entero positivo.',
    });
  }
  req.parsedId = id;
  return next();
}

module.exports = {
  parsePositiveInt,
  parseNonNegativeInt,
  parseNonNegativeNumber,
  isNonEmptyString,
  isValidEmail,
  validateIdParam,
};
