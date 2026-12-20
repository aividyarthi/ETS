import { Op } from 'sequelize';
import { AuditEvent } from '../models/index.js';
import { GENESIS_HASH, eventHash, hashedFields } from './audit.js';

const PAGE = 1000;

/** Walks the chain in id order and recomputes every hash and link; the first row that fails is firstBrokenId. */
export async function verifyChain(): Promise<{ ok: boolean; checked: number; firstBrokenId: string | null }> {
  let expectedPrev = GENESIS_HASH;
  let checked = 0;
  let afterId = '0';
  for (;;) {
    const rows = await AuditEvent.findAll({ where: { id: { [Op.gt]: afterId } }, order: [['id', 'ASC']], limit: PAGE });
    for (const row of rows) {
      const { id, prevHash, hash, ...fields } = row.get({ plain: true });
      if (prevHash !== expectedPrev || hash !== eventHash(hashedFields(fields), prevHash)) {
        return { ok: false, checked, firstBrokenId: id };
      }
      expectedPrev = hash;
      checked++;
    }
    if (rows.length < PAGE) return { ok: true, checked, firstBrokenId: null };
    afterId = rows[rows.length - 1].id;
  }
}
