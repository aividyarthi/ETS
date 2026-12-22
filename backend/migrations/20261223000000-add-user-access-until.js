// Last day (UTC) an auditor can sign in; null for everyone else.
export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('users', 'access_until', { type: Sequelize.DATEONLY, allowNull: true });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('users', 'access_until');
}
