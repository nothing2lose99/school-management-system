import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { FieldErrors } from '@sm/shared';

/** Lỗi nghiệp vụ có mã HTTP và lỗi theo từng trường (cho form) */
export class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: FieldErrors,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, fieldErrors?: FieldErrors) => new ServiceError(400, message, fieldErrors);
export const notFound = (message: string) => new ServiceError(404, message);
export const conflict = (message: string, fieldErrors?: FieldErrors) => new ServiceError(409, message, fieldErrors);

/** Bọc handler để chuyển ServiceError thành response JSON */
export const handle =
  (fn: (req: Request, res: Response, next: NextFunction) => unknown | Promise<unknown>): RequestHandler =>
  async (req, res, next) => {
    try {
      await fn(req, res, next);
    } catch (e) {
      if (e instanceof ServiceError) {
        res.status(e.status).json({ message: e.message, fieldErrors: e.fieldErrors });
        return;
      }
      console.error(e);
      res.status(500).json({ message: 'Lỗi hệ thống, vui lòng thử lại' });
    }
  };
