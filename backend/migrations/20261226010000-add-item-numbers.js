// The number of a case, plan or run within its project: the 7 of HC-TC-7. Stops when there are rows without one.
const tables = ['cases', 'plans', 'runs'];

export async function up(queryInterface, Sequelize) {
  for (const table of tables) {
    const [[{ n }]] = await queryInterface.sequelize.query(`SELECT count(*)::int AS n FROM "${table}"`);
    if (n > 0)
      throw new Error(`${n} ${table} exist without a number, deleted ones included. Back up and clear them first.`);
  }
  const { INTEGER, STRING } = Sequelize;
  await queryInterface.sequelize.transaction(async (transaction) => {
    for (const table of tables) {
      await queryInterface.addColumn(table, 'number', { type: INTEGER, allowNull: false }, { transaction });
    }
    // cases don't hold their project, so only the counter keeps theirs unique
    for (const table of ['plans', 'runs']) {
      const name = `${table}_project_number`;
      await queryInterface.addIndex(table, ['projectId', 'number'], { name, unique: true, transaction });
    }
    await queryInterface.createTable(
      'projectCounters',
      {
        projectId: {
          type: INTEGER,
          primaryKey: true,
          references: { model: 'projects', key: 'id' },
          onDelete: 'CASCADE',
        },
        kind: { type: STRING(2), primaryKey: true },
        last: { type: INTEGER, allowNull: false },
      },
      { transaction }
    );
  });
}

export async function down(queryInterface) {
  await queryInterface.dropTable('projectCounters');
  for (const table of tables) await queryInterface.removeColumn(table, 'number');
}
