const LONG_TEXT = [
  ['cases', 'description', true],
  ['cases', 'preConditions', true],
  ['cases', 'expectedResults', true],
  ['steps', 'step', false],
  ['steps', 'result', false],
];

export async function up(queryInterface, Sequelize) {
  await queryInterface.sequelize.transaction(async (transaction) => {
    for (const [table, column, allowNull] of LONG_TEXT)
      await queryInterface.changeColumn(table, column, { type: Sequelize.TEXT, allowNull }, { transaction });
    await queryInterface.addColumn('cases', 'externalId', { type: Sequelize.TEXT, allowNull: true }, { transaction });
    await queryInterface.addColumn('cases', 'importedAt', { type: Sequelize.DATE, allowNull: true }, { transaction });
  });
}

// Fails, changing nothing, when a text is over 255 characters: shorten it by hand first, so nothing is cut silently.
export async function down(queryInterface, Sequelize) {
  await queryInterface.sequelize.transaction(async (transaction) => {
    await queryInterface.removeColumn('cases', 'importedAt', { transaction });
    await queryInterface.removeColumn('cases', 'externalId', { transaction });
    for (const [table, column, allowNull] of LONG_TEXT)
      await queryInterface.changeColumn(table, column, { type: Sequelize.STRING, allowNull }, { transaction });
  });
}
