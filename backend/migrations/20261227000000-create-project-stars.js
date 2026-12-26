// The projects a person marked for themselves.
export async function up(queryInterface, Sequelize) {
  const { INTEGER } = Sequelize;
  const key = (model) => ({
    type: INTEGER,
    primaryKey: true,
    references: { model, key: 'id' },
    onDelete: 'CASCADE',
  });
  await queryInterface.createTable('projectStars', { userId: key('users'), projectId: key('projects') });
}

export async function down(queryInterface) {
  await queryInterface.dropTable('projectStars');
}
