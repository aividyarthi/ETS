export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('runs', 'planId', {
    type: Sequelize.INTEGER,
    allowNull: true,
    references: { model: 'plans', key: 'id' },
    onDelete: 'SET NULL',
  });
  await queryInterface.addIndex('runs', ['planId']);
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('runs', 'planId');
}
