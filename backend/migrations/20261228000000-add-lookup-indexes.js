// For the last result of a case and the last sign-in of a person.
const SIGN_INS = 'audit_events_sign_ins';

export async function up(queryInterface) {
  await queryInterface.addIndex('runCases', ['caseId']);
  await queryInterface.addIndex('auditEvents', ['entityId', 'occurredAt'], {
    name: SIGN_INS,
    where: { entityType: 'user', action: 'auth.sign_in' },
  });
}

export async function down(queryInterface) {
  await queryInterface.removeIndex('auditEvents', SIGN_INS);
  await queryInterface.removeIndex('runCases', ['caseId']);
}
