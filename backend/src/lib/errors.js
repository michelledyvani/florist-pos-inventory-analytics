export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const badRequest = (m, d) => new AppError(400, 'BAD_REQUEST', m, d);
export const notFound = (m = 'Data tidak ditemukan') => new AppError(404, 'NOT_FOUND', m);
export const conflict = (code, m, d) => new AppError(409, code, m, d);
export const forbidden = (m = 'Anda tidak punya akses') => new AppError(403, 'FORBIDDEN', m);
