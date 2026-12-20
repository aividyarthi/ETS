import { sequelize } from '../db.js';
import { verifyChain } from '../services/auditVerify.js';

// npm run verify-audit: prints the chain check and exits 1 when the chain is broken.
// (no top-level await: tsconfig targets es6)
verifyChain()
  .then(async (result) => {
    console.log(JSON.stringify(result));
    await sequelize.close();
    process.exit(result.ok ? 0 : 1);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exit(2);
  });
