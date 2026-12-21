export async function up(queryInterface, Sequelize) {
  await queryInterface.createTable('runCaseSteps', {
    id: { type: Sequelize.INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
    runCaseId: {
      type: Sequelize.INTEGER,
      allowNull: false,
      references: { model: 'runCases', key: 'id' },
      onDelete: 'CASCADE',
    },
    // no FK: steps are hard-deleted, the result keeps its copied text
    stepId: { type: Sequelize.INTEGER, allowNull: false },
    stepNo: { type: Sequelize.INTEGER, allowNull: false },
    stepText: { type: Sequelize.TEXT, allowNull: true },
    expectedText: { type: Sequelize.TEXT, allowNull: true },
    status: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
    testedByUserId: {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
    },
    testedAt: { type: Sequelize.DATE, allowNull: true },
    createdAt: { type: Sequelize.DATE, allowNull: false },
    updatedAt: { type: Sequelize.DATE, allowNull: false },
    deletedAt: { type: Sequelize.DATE, allowNull: true },
  });
  await queryInterface.addIndex('runCaseSteps', ['runCaseId', 'stepId'], {
    unique: true,
    where: { deletedAt: null },
    name: 'run_case_steps_run_case_id_step_id',
  });
}

export async function down(queryInterface) {
  await queryInterface.dropTable('runCaseSteps');
}
