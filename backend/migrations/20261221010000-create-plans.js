export async function up(queryInterface, Sequelize) {
  const { INTEGER, TEXT, DATE, ARRAY, JSONB } = Sequelize;
  const timestamps = {
    createdAt: { type: DATE, allowNull: false },
    updatedAt: { type: DATE, allowNull: false },
    deletedAt: { type: DATE, allowNull: true },
  };
  await queryInterface.createTable('plans', {
    id: { type: INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
    projectId: { type: INTEGER, allowNull: false, references: { model: 'projects', key: 'id' }, onDelete: 'CASCADE' },
    title: { type: TEXT, allowNull: false },
    description: { type: TEXT, allowNull: true },
    createdByUserId: { type: INTEGER, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
    ...timestamps,
  });
  await queryInterface.addIndex('plans', ['projectId']);
  await queryInterface.createTable('planQueries', {
    id: { type: INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
    planId: { type: INTEGER, allowNull: false, references: { model: 'plans', key: 'id' }, onDelete: 'CASCADE' },
    kind: { type: TEXT, allowNull: false },
    title: { type: TEXT, allowNull: false },
    caseIds: { type: ARRAY(INTEGER), allowNull: false, defaultValue: [] },
    folderIds: { type: ARRAY(INTEGER), allowNull: false, defaultValue: [] },
    conditions: { type: JSONB, allowNull: false, defaultValue: {} },
    ...timestamps,
  });
  await queryInterface.addConstraint('planQueries', {
    fields: ['kind'],
    type: 'check',
    name: 'planQueries_kind_check',
    where: { kind: ['list', 'folders', 'conditions'] },
  });
  await queryInterface.addIndex('planQueries', ['planId']);
}

export async function down(queryInterface) {
  await queryInterface.dropTable('planQueries');
  await queryInterface.dropTable('plans');
}
