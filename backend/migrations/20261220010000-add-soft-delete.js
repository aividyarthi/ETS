const TABLES = ['projects', 'folders', 'cases', 'runs', 'runCases', 'attachments'];
const RUN_CASE_INDEX = 'run_cases_run_id_case_id';

export async function up(queryInterface, Sequelize) {
  for (const table of TABLES) {
    await queryInterface.addColumn(table, 'deletedAt', { type: Sequelize.DATE, allowNull: true });
  }
  // a case removed from a run (soft-deleted run case) can be added again as a new row
  await queryInterface.removeIndex('runCases', ['runId', 'caseId']);
  await queryInterface.addIndex('runCases', ['runId', 'caseId'], {
    name: RUN_CASE_INDEX,
    unique: true,
    where: { deletedAt: null },
  });
}

export async function down(queryInterface) {
  await queryInterface.removeIndex('runCases', RUN_CASE_INDEX);
  // rollback is lossy by nature: dropping deletedAt revives every soft-deleted row, and duplicates would break the old index
  await queryInterface.sequelize.query(`DELETE FROM "runCases" WHERE "deletedAt" IS NOT NULL`);
  await queryInterface.addIndex('runCases', ['runId', 'caseId'], { unique: true });
  for (const table of TABLES) {
    await queryInterface.removeColumn(table, 'deletedAt');
  }
}
