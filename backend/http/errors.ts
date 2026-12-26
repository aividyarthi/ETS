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

/** Whether the database refused with this SQLSTATE, as raised or wrapped by Sequelize. */
function hasSqlState(err: unknown, state: string): boolean {
  const e = err as { code?: unknown; parent?: { code?: unknown }; original?: { code?: unknown } } | null;
  return [e?.code, e?.parent?.code, e?.original?.code].includes(state);
}

/** The database lock trigger's error. */
export const isRunLocked = (err: unknown): boolean => hasSqlState(err, 'ETS01');

export const runLocked = () => new HttpError(409, { error: 'This run is signed off. Reopen it to make changes.' });

export async function guard<T>(body500: string | object, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    // 22001: longer than its column. Names and titles hold 255; the shorter columns are checked before the write.
    if (hasSqlState(err, '22001')) throw new HttpError(400, { error: 'Names and titles must be at most 255 characters' });
    console.error(err);
    // a write the service lock check missed, refused by the trigger
    throw isRunLocked(err) ? runLocked() : new HttpError(500, body500);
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
