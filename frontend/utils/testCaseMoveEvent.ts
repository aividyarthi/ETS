const eventBus = new EventTarget();
const TEST_CASE_MOVE = 'testCasesMove';

type MoveEventDetail = {
  testCaseIds: number[];
  targetFolderId: number;
};

export const emitMoveEvent = (ids: number[], targetFolderId: number) => {
  eventBus.dispatchEvent(
    new CustomEvent(TEST_CASE_MOVE, { detail: { testCaseIds: ids, targetFolderId: targetFolderId } })
  );
};

export const onMoveEvent = (listener: (event: CustomEvent<MoveEventDetail>) => void) => {
  const handler = (e: Event) => listener(e as CustomEvent);
  eventBus.addEventListener(TEST_CASE_MOVE, handler);
  return () => eventBus.removeEventListener(TEST_CASE_MOVE, handler);
};

const CASES_CHANGED = 'casesChanged';

/** Cases were created, deleted, moved or copied: the folder tree reloads its counts. */
export const emitCasesChanged = () => eventBus.dispatchEvent(new Event(CASES_CHANGED));

export const onCasesChanged = (listener: () => void) => {
  eventBus.addEventListener(CASES_CHANGED, listener);
  return () => eventBus.removeEventListener(CASES_CHANGED, listener);
};
