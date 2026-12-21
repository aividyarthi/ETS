// Second layer of the sign-off lock (the services check first): a done run (state 4) and its rows refuse changes.
const refuse = `RAISE EXCEPTION 'run is signed off' USING ERRCODE = 'ETS01'`;
const done = 4;

const functions = {
  runs: `
    DECLARE latest "runSignOffs"%ROWTYPE;
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF OLD.state = ${done} THEN ${refuse}; END IF;
        RETURN OLD;
      END IF;
      IF TG_OP = 'UPDATE' AND OLD.state = ${done} THEN
        SELECT * INTO latest FROM "runSignOffs" WHERE "runId" = OLD.id ORDER BY id DESC LIMIT 1;
        -- leaving done: only the state (and updatedAt) changes, after a recorded reopen
        IF NEW.state IS NOT DISTINCT FROM ${done}
          OR to_jsonb(NEW) - 'state' - 'updatedAt' <> to_jsonb(OLD) - 'state' - 'updatedAt'
          OR latest.id IS NULL OR latest."reopenedAt" IS NULL THEN ${refuse}; END IF;
      ELSIF NEW.state = ${done} THEN
        -- entering done: only with an active sign-off (a new run has none)
        IF TG_OP = 'INSERT' THEN ${refuse}; END IF;
        SELECT * INTO latest FROM "runSignOffs" WHERE "runId" = NEW.id ORDER BY id DESC LIMIT 1;
        IF latest.id IS NULL OR latest."reopenedAt" IS NOT NULL THEN ${refuse}; END IF;
      END IF;
      RETURN NEW;
    END`,
  runCases: rowLock((rec) => `ets_run_locked(${rec}."runId")`),
  runCaseSteps: rowLock((rec) => `ets_run_case_locked(${rec}."runCaseId")`),
  runCaseAttachments: rowLock((rec) => `ets_run_case_locked(${rec}."runCaseId")`),
  // a run case attachment delete is a soft delete (UPDATE) of the attachment; the link row stays
  attachments: `
    BEGIN
      IF EXISTS (SELECT 1 FROM "runCaseAttachments" l WHERE l."attachmentId" = OLD.id AND ets_run_case_locked(l."runCaseId"))
        THEN ${refuse}; END IF;
      IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
      RETURN NEW;
    END`,
  runSignOffs: `
    DECLARE reopen text[] := ARRAY['reopenedByUserId', 'reopenedByLabel', 'reopenedAt', 'reopenReason', 'updatedAt'];
    BEGIN
      IF to_jsonb(NEW) - reopen <> to_jsonb(OLD) - reopen
        OR OLD."reopenedAt" IS NOT NULL OR NEW."reopenedAt" IS NULL
        OR btrim(coalesce(NEW."reopenReason", '')) = ''
        OR OLD.id <> (SELECT max(id) FROM "runSignOffs" WHERE "runId" = OLD."runId") THEN ${refuse}; END IF;
      RETURN NEW;
    END`,
};

const events = {
  runs: 'INSERT OR UPDATE OR DELETE',
  runCases: 'INSERT OR UPDATE OR DELETE',
  runCaseSteps: 'INSERT OR UPDATE OR DELETE',
  runCaseAttachments: 'INSERT OR UPDATE OR DELETE',
  attachments: 'UPDATE OR DELETE',
  runSignOffs: 'UPDATE',
};

function rowLock(locked) {
  return `
    BEGIN
      IF TG_OP <> 'INSERT' AND ${locked('OLD')} THEN ${refuse}; END IF;
      IF TG_OP <> 'DELETE' AND ${locked('NEW')} THEN ${refuse}; END IF;
      IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
      RETURN NEW;
    END`;
}

export async function up(queryInterface) {
  const q = (sql) => queryInterface.sequelize.query(sql);
  await q(`CREATE FUNCTION ets_run_locked(run_id integer) RETURNS boolean LANGUAGE sql STABLE AS
    $$ SELECT EXISTS (SELECT 1 FROM runs WHERE id = run_id AND state = ${done}) $$`);
  await q(`CREATE FUNCTION ets_run_case_locked(run_case_id integer) RETURNS boolean LANGUAGE sql STABLE AS
    $$ SELECT EXISTS (SELECT 1 FROM "runCases" rc JOIN runs r ON r.id = rc."runId" WHERE rc.id = run_case_id AND r.state = ${done}) $$`);
  for (const [table, body] of Object.entries(functions)) {
    await q(`CREATE FUNCTION ets_lock_${table}() RETURNS trigger LANGUAGE plpgsql AS $$${body}$$`);
    await q(`CREATE TRIGGER ets_lock_${table}_trg BEFORE ${events[table]} ON "${table}" FOR EACH ROW EXECUTE FUNCTION ets_lock_${table}()`);
  }
}

export async function down(queryInterface) {
  const q = (sql) => queryInterface.sequelize.query(sql);
  for (const table of Object.keys(functions)) {
    await q(`DROP TRIGGER IF EXISTS ets_lock_${table}_trg ON "${table}"`);
    await q(`DROP FUNCTION IF EXISTS ets_lock_${table}()`);
  }
  await q('DROP FUNCTION IF EXISTS ets_run_case_locked(integer)');
  await q('DROP FUNCTION IF EXISTS ets_run_locked(integer)');
}
