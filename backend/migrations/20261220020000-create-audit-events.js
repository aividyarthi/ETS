export async function up(queryInterface, Sequelize) {
  const { BIGINT, DATE, INTEGER, JSONB, TEXT } = Sequelize;
  const text = (allowNull) => ({ type: TEXT, allowNull });
  await queryInterface.createTable('auditEvents', {
    id: { type: BIGINT, primaryKey: true, autoIncrement: true },
    occurredAt: { type: DATE, allowNull: false },
    actorType: text(false),
    actorId: { type: INTEGER, allowNull: true },
    actorLabel: text(false),
    action: text(false),
    entityType: text(false),
    entityId: { type: INTEGER, allowNull: true },
    // no foreign key: history outlives anything it names
    projectId: { type: INTEGER, allowNull: true },
    before: { type: JSONB, allowNull: true },
    after: { type: JSONB, allowNull: true },
    requestId: text(true),
    ip: text(true),
    userAgent: text(true),
    prevHash: text(false),
    hash: text(false),
  });
  await queryInterface.addIndex('auditEvents', ['entityType', 'entityId']);
  await queryInterface.addIndex('auditEvents', ['projectId']);
  await queryInterface.addIndex('auditEvents', ['occurredAt']);
  await queryInterface.addIndex('auditEvents', ['actorId']);
  // append-only for the app: it keeps SELECT and INSERT (and the sequence) from the default privileges
  await queryInterface.sequelize.query(`
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'emts_app') THEN
        REVOKE UPDATE, DELETE, TRUNCATE ON "auditEvents" FROM emts_app;
      END IF;
    END $$;`);
}

export async function down(queryInterface) {
  await queryInterface.dropTable('auditEvents');
}
