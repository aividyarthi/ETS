// Short unique name of a project (HC), the start of its items' IDs. Existing projects have none and nobody can guess
// it, so this stops when there are any: it never deletes or makes one up.
export async function up(queryInterface, Sequelize) {
  const [[{ n }]] = await queryInterface.sequelize.query('SELECT count(*)::int AS n FROM projects');
  if (n > 0)
    throw new Error(`${n} project(s) exist without a key, archived ones included. Back up and clear them first.`);
  await queryInterface.sequelize.transaction(async (transaction) => {
    await queryInterface.addColumn('projects', 'key', { type: Sequelize.STRING(3), allowNull: false }, { transaction });
    await queryInterface.addIndex('projects', ['key'], { name: 'projects_key', unique: true, transaction });
  });
}

export async function down(queryInterface) {
  await queryInterface.removeColumn('projects', 'key');
}
