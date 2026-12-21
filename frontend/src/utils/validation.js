const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const rules = {
  required: (label) => (v) => (v == null || String(v).trim() === "" ? `${label} is required` : null),
  email: () => (v) => (v && !EMAIL.test(v.trim()) ? "Enter a valid email address" : null),
  mobile: () => (v) => (v && !/^[6-9]\d{9}$/.test(v.replace(/[\s-]/g, "").replace(/^\+?91/, "")) ? "Enter a valid 10-digit mobile number" : null),
  minLength: (n, label) => (v) => (v && v.length < n ? `${label} must be at least ${n} characters` : null),
  strongPassword: () => (v) =>
    v && !(/[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v)) ? "Use upper- and lower-case letters and a number" : null,
  matches: (other, message) => (v, values) => (v !== values[other] ? message : null),
  positive: (label) => (v) => (v !== "" && v != null && !(Number(v) > 0) ? `${label} must be greater than 0` : null),
  range: (min, max, label) => (v) =>
    v !== "" && v != null && (Number(v) < min || Number(v) > max) ? `${label} must be between ${min} and ${max}` : null,
  checked: (message) => (v) => (!v ? message : null),
};

/** Runs a schema of { field: [rule, ...] } and returns { field: firstError }. */
export function validate(values, schema) {
  const errors = {};
  for (const [field, fieldRules] of Object.entries(schema)) {
    for (const rule of fieldRules) {
      const error = rule(values[field], values);
      if (error) {
        errors[field] = error;
        break;
      }
    }
  }
  return errors;
}
