// How each project matched its import columns last time.
export async function up(queryInterface, Sequelize) {
  const { INTEGER, DATE, JSONB } = Sequelize;
  await queryInterface.createTable('caseImportMappings', {
    id: { type: INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
    projectId: {
      type: INTEGER,
      allowNull: false,
      unique: true,
      references: { model: 'projects', key: 'id' },
      onDelete: 'CASCADE',
    },
    settings: { type: JSONB, allowNull: false },
    createdAt: { type: DATE, allowNull: false },
    updatedAt: { type: DATE, allowNull: false },
  });
}

export async function down(queryInterface) {
  await queryInterface.dropTable('caseImportMappings');
}
