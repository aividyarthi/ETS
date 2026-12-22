// No backfill: a hash made now would say nothing about the time before it.
export async function up(queryInterface, Sequelize) {
  await queryInterface.addColumn('attachments', 'sha256', { type: Sequelize.TEXT, allowNull: true });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('attachments', 'sha256');
}
