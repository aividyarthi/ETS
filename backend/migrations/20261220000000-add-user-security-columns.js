export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('users', 'is_active', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  });
  await queryInterface.addColumn('users', 'token_version', {
    type: Sequelize.INTEGER,
    allowNull: false,
    defaultValue: 0,
  });
  await queryInterface.addColumn('users', 'must_change_password', {
    type: Sequelize.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('users', 'must_change_password');
  await queryInterface.removeColumn('users', 'token_version');
  await queryInterface.removeColumn('users', 'is_active');
}
