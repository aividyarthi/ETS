// Personal keys an assistant uses to act as their owner. Only the sha256 of a key is stored.
export async function up(queryInterface, Sequelize) {
  const { INTEGER, DATE, TEXT } = Sequelize;
  await queryInterface.createTable('apiKeys', {
    id: { type: INTEGER, allowNull: false, autoIncrement: true, primaryKey: true },
    userId: {
      type: INTEGER,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    name: { type: TEXT, allowNull: false },
    prefix: { type: TEXT, allowNull: false },
    keyHash: { type: TEXT, allowNull: false, unique: true },
    // the owner's when the key was made: a password change or deactivation moves theirs on and ends the key
    tokenVersion: { type: INTEGER, allowNull: false },
    expiresAt: { type: DATE, allowNull: false },
    lastUsedAt: { type: DATE, allowNull: true },
    revokedAt: { type: DATE, allowNull: true },
    createdAt: { type: DATE, allowNull: false },
    updatedAt: { type: DATE, allowNull: false },
  });
  await queryInterface.addIndex('apiKeys', ['userId']);
}

export async function down(queryInterface) {
  await queryInterface.dropTable('apiKeys');
}
