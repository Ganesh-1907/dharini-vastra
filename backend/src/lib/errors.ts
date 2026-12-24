export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}
export const badRequest = (message: string, code = 'bad_request', fields?: Record<string, string>) =>
  new AppError(400, code, message, fields);
export const unauthorised = (message = 'Please log in to continue.') => new AppError(401, 'unauthorised', message);
export const forbidden = (message = 'You do not have permission to do this.') => new AppError(403, 'forbidden', message);
export const notFound = (what = 'This page') => new AppError(404, 'not_found', `${what} was not found.`);
export const conflict = (message: string, code = 'conflict') => new AppError(409, code, message);
