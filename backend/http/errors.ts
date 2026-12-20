import type { ErrorRequestHandler, Response } from 'express';
import { ValidateError } from '@tsoa/runtime';

export class HttpError extends Error {
  constructor(
    public status: number,
    public body: string | object
  ) {
    super(typeof body === 'string' ? body : JSON.stringify(body));
  }
}

export async function guard<T>(body500: string | object, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error(err);
    throw new HttpError(500, body500);
  }
}

/** String bodies go out as text, objects as JSON. */
export const sendHttpError = (res: Response, err: HttpError) =>
  typeof err.body === 'string' ? res.status(err.status).send(err.body) : res.status(err.status).json(err.body);

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return sendHttpError(res, err);
  if (err instanceof ValidateError) {
    return res.status(400).json({ error: 'Invalid request', details: err.fields });
  }
  // keep Express's default for errors that carry a status (e.g. body-parser's 400 on malformed JSON)
  const status = err?.status ?? err?.statusCode;
  if (Number.isInteger(status) && status >= 400 && status < 600) return res.sendStatus(status);
  console.error(err);
  res.status(500).json({ error: 'Internal Server Error' });
};
