export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('runCases', 'testedByUserId', {
    type: Sequelize.INTEGER,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
  });
  await queryInterface.addColumn('runCases', 'testedAt', { type: Sequelize.DATE, allowNull: true });
  await queryInterface.addColumn('runCases', 'statusFromSteps', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('runCases', 'statusFromSteps');
  await queryInterface.removeColumn('runCases', 'testedAt');
  await queryInterface.removeColumn('runCases', 'testedByUserId');
}
