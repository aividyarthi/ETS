export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('cases', 'ownerUserId', {
    type: Sequelize.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
  });
  await queryInterface.addIndex('cases', ['ownerUserId']);
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('cases', 'ownerUserId');
}
