export async function up(queryInterface, Sequelize) {
  const { DATE, INTEGER, JSONB, TEXT } = Sequelize;
  const fk = (model, allowNull) => ({ type: INTEGER, allowNull, references: { model, key: 'id' }, onDelete: 'RESTRICT' });
  await queryInterface.createTable('runSignOffs', {
    id: { type: INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
    runId: fk('runs', false),
    projectId: { type: INTEGER, allowNull: false },
    signedByUserId: fk('users', false),
    signedByLabel: { type: TEXT, allowNull: false },
    signedAt: { type: DATE, allowNull: false },
    comment: { type: TEXT, allowNull: true },
    payload: { type: JSONB, allowNull: false },
    hash: { type: TEXT, allowNull: false },
    reopenedByUserId: fk('users', true),
    reopenedByLabel: { type: TEXT, allowNull: true },
    reopenedAt: { type: DATE, allowNull: true },
    reopenReason: { type: TEXT, allowNull: true },
    createdAt: { type: DATE, allowNull: false },
    updatedAt: { type: DATE, allowNull: false },
  });
  await queryInterface.addIndex('runSignOffs', ['runId']);
  // sign-offs are evidence: the app may insert and (one reopen, enforced by a trigger) update, never remove
  await queryInterface.sequelize.query(`
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'emts_app') THEN
        REVOKE DELETE, TRUNCATE ON "runSignOffs" FROM emts_app;
      END IF;
    END $$;`);
  // done and closed were picked by hand before sign-off existed: none of them is signed off
  await queryInterface.sequelize.query('UPDATE runs SET state = 2 WHERE state IN (4, 5)');
}

// states moved to under review stay there
export async function down(queryInterface) {
  await queryInterface.dropTable('runSignOffs');
}
