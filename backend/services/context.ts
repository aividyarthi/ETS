import type express from 'express';
import type { Transaction } from 'sequelize';
import { sequelize } from '../db.js';
import type { AuditEntry } from './audit.js';

export interface WriteContext {
  actor: { type: 'user' | 'api_key' | 'system'; id: number | null; label: string };
  transaction: Transaction;
  request?: { ip?: string; userAgent?: string; requestId?: string };
  /** Events held back until the write ends, see `recordTogether`. */
  pending?: AuditEntry[];
}

export const requestInfo = (req?: express.Request) =>
  req ? { ip: req.ip, userAgent: req.get('user-agent'), requestId: req.requestId } : undefined;

export async function inWrite<T>(req: express.Request, fn: (ctx: WriteContext) => Promise<T>): Promise<T> {
  const user = req.user;
  if (!user) throw new Error('inWrite requires an authenticated request');
  const label = req.viaApi ? `${user.email} (via API)` : user.email;
  return sequelize.transaction((transaction) =>
    fn({ actor: { type: 'user', id: user.id, label }, transaction, request: requestInfo(req) })
  );
}

export function systemContext(label: string, transaction: Transaction, req?: express.Request): WriteContext {
  return { actor: { type: 'system', id: null, label }, transaction, request: requestInfo(req) };
}
