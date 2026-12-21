export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('runs', 'rerunOfRunId', {
    type: Sequelize.INTEGER,
    allowNull: true,
    references: { model: 'runs', key: 'id' },
    onDelete: 'SET NULL',
  });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('runs', 'rerunOfRunId');
}
