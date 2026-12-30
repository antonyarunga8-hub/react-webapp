export class AppError extends Error {
  constructor(status, code, message, extra) { super(message); this.status = status; this.code = code; this.extra = extra; }
}
export const bad = (message, code = 'invalid_request', extra) => new AppError(400, code, message, extra);
export const unauthorized = (message = 'Sign in to continue.', code = 'unauthenticated') => new AppError(401, code, message);
export const forbidden = (message = 'You do not have permission to do that.', code = 'forbidden') => new AppError(403, code, message);
export const notFound = (what = 'Record') => new AppError(404, 'not_found', `${what} not found.`);
export const conflict = (message, code = 'conflict') => new AppError(409, code, message);
