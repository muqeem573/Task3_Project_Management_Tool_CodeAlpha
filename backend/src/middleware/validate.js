/**
 * validate.js — minimal, dependency-free request validation.
 * Usage: validate({ email: 'required|email', password: 'required|min:6' })
 * Keeps the project free of heavier validation libraries while still giving
 * clear 400 responses for bad input.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkRule(value, rule) {
  const [name, arg] = rule.split(':');
  switch (name) {
    case 'required':
      return value !== undefined && value !== null && String(value).trim() !== '';
    case 'email':
      return typeof value === 'string' && EMAIL_RE.test(value);
    case 'min':
      return typeof value === 'string' && value.length >= Number(arg);
    case 'number':
      return !Number.isNaN(Number(value));
    case 'positive':
      return Number(value) > 0;
    default:
      return true;
  }
}

function validate(schema) {
  return (req, res, next) => {
    const errors = [];
    Object.entries(schema).forEach(([field, ruleString]) => {
      const rules = ruleString.split('|');
      const value = req.body ? req.body[field] : undefined;
      rules.forEach((rule) => {
        if (!checkRule(value, rule)) {
          errors.push(`${field} failed rule "${rule}"`);
        }
      });
    });
    if (errors.length) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }
    return next();
  };
}

module.exports = validate;
