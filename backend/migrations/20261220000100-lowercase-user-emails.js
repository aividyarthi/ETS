// Sign-in and sign-up now look emails up lower-cased and trimmed. The unique index makes this fail loudly
// if two accounts differ only by case.
export async function up(queryInterface) {
  await queryInterface.sequelize.query('UPDATE users SET email = lower(trim(email))');
}

// No-op: the original casing is gone.
export async function down() {}
