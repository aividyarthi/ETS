import { getFilenameFromContentDisposition } from '@/utils/request';
import { logError } from '@/utils/errorHandler';
import { CaseType } from '@/types/case';
import { RunType, RunCaseType, CaseSelection, RunCaseStepView, RunSignOffType, FrozenCaseType } from '@/types/run';
import Config from '@/config/config';
import { MemberType } from '@/types/user';
import { AUDITOR_ROLE, testRunCaseStatus } from '@/config/selection';
const apiServer = Config.apiServer;

async function fetchRun(jwt: string, runId: number) {
  const url = `${apiServer}/runs/${runId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  const data = await response.json();
  return data;
}

async function fetchRuns(jwt: string, projectId: number) {
  const url = `${apiServer}/runs?projectId=${projectId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  const data = await response.json();
  return data;
}

async function createRun(jwt: string, projectId: number, name: string, description: string) {
  const newTestRun = {
    name,
    configurations: 0,
    description,
    state: 0,
  };

  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(newTestRun),
  };

  const url = `${apiServer}/runs?projectId=${projectId}`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const data = await response.json();
    return data;
  } catch (error: unknown) {
    logError('Error creating new test run:', error);
    throw error;
  }
}

/** A run and its run cases in one call; a 400 'No cases to add' is thrown as that message. */
async function createRunWithCases(
  jwt: string,
  projectId: string,
  body: { name: string; description: string; selection: CaseSelection; assign: 'owner' | number | null }
): Promise<RunType> {
  const response = await fetch(`${apiServer}/runs/with-cases?projectId=${projectId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `HTTP error! Status: ${response.status}`);
  }
  return response.json();
}

async function createRerun(
  jwt: string,
  runId: number,
  body: { name: string; statuses: number[]; assign: 'keep' | number | null }
): Promise<RunType> {
  const response = await fetch(`${apiServer}/runs/${runId}/rerun`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? `HTTP error! Status: ${response.status}`);
  }
  return response.json();
}

// Sign-off requests throw the server's error text, so the dialogs can show it.
async function signOffRequest(jwt: string, runId: number, path: string, body?: object) {
  const response = await fetch(`${apiServer}/runs/${runId}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? `HTTP error! Status: ${response.status}`);
  return data;
}

const signOffRun = (jwt: string, runId: number, comment: string): Promise<RunSignOffType> =>
  signOffRequest(jwt, runId, 'sign-off', { comment });

const reopenRun = async (jwt: string, runId: number, reason: string): Promise<void> => {
  await signOffRequest(jwt, runId, 'reopen', { reason });
};

const fetchSignOff = (jwt: string, runId: number): Promise<RunSignOffType & { payload: { cases: FrozenCaseType[] } }> =>
  signOffRequest(jwt, runId, 'sign-off');

async function updateRun(jwt: string, updateTestRun: RunType) {
  const fetchOptions = {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(updateTestRun),
  };

  const url = `${apiServer}/runs/${updateTestRun.id}`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const data = await response.json();
    return data;
  } catch (error: unknown) {
    logError('Error updating run:', error);
    throw error;
  }
}

async function deleteRun(jwt: string, runId: number) {
  const fetchOptions = {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  };

  const url = `${apiServer}/runs/${runId}`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  } catch (error: unknown) {
    logError('Error deleting run:', error);
    throw error;
  }
}

async function download(jwt: string, path: string) {
  const response = await fetch(`${apiServer}/runs/${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${jwt}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  return response;
}

/** Saves a download under the name the server gives it. */
async function saveDownload(response: Response, fallbackName: string) {
  const filename = getFilenameFromContentDisposition(response.headers.get('content-disposition')) ?? fallbackName;

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
}

async function exportRun(jwt: string, runId: number, type: 'xlsx' | 'xml' | 'json' | 'csv' | 'zip') {
  await saveDownload(await download(jwt, `download/${runId}?type=${type}`), `cases.${type}`);
}

/** Every run created from one day to another (YYYY-MM-DD, UTC, both included), as an Excel file. */
async function exportRunList(jwt: string, projectId: number, from: string, to: string) {
  await saveDownload(await download(jwt, `export?projectId=${projectId}&from=${from}&to=${to}`), 'runs.xlsx');
}

/** The printable report, in its own tab. */
async function openRunReport(jwt: string, runId: number) {
  // opened before the request: browsers block a tab that opens later than the click
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('The browser blocked the report tab');
  try {
    const blob = await (await download(jwt, `download/${runId}?type=html`)).blob();
    // never revoked: reloading the tab needs the URL, and it goes when this page does
    tab.location.href = window.URL.createObjectURL(blob);
  } catch (error: unknown) {
    tab.close();
    throw error;
  }
}

async function fetchRunCases(jwt: string, runId: number) {
  const url = `${apiServer}/runcases?runId=${runId}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  const data = await response.json();
  return data;
}

function changeStatus(changeCaseId: number, newStatus: number, currentTestCases: CaseType[]): CaseType[] {
  const updatedTestCases = [...currentTestCases];

  const found = updatedTestCases.find((testCase) => testCase.id === changeCaseId);
  if (found && found.RunCases && testRunCaseStatus.length > 0) {
    const runCase = found.RunCases[0];
    if (runCase.editState === 'notChanged') {
      runCase.status = newStatus;
      runCase.editState = 'changed';
    } else if (runCase.editState === 'changed') {
      runCase.status = newStatus;
    } else if (runCase.editState === 'new') {
      runCase.status = newStatus;
    } else if (runCase.editState === 'deleted') {
      // do nothing
    }
  }

  return updatedTestCases;
}

function includeExcludeTestCases(
  isInclude: boolean,
  keys: number[],
  runId: number,
  currentTestCases: CaseType[]
): CaseType[] {
  const updatedTestCases = [...currentTestCases];

  if (isInclude) {
    keys.forEach((caseId) => {
      const targetCase = updatedTestCases.find((testCase) => testCase.id === caseId);
      if (!targetCase) {
        console.error('failed to find target case');
        return;
      }

      if (targetCase.RunCases && targetCase.RunCases.length > 0) {
        // already included
        if (targetCase.RunCases[0].editState === 'notChanged') {
          // do nothing
        } else if (targetCase.RunCases[0].editState === 'changed') {
          // do nothing
        } else if (targetCase.RunCases[0].editState === 'new') {
          // do nothing
        } else if (targetCase.RunCases[0].editState === 'deleted') {
          if (targetCase.RunCases[0].id > 0) {
            // when id is valid (already included)
            targetCase.RunCases[0].editState = 'changed';
          } else {
            // when id is invalid (has not included)
            targetCase.RunCases[0].editState = 'new';
          }
        }
      } else {
        const newRunCase = {
          id: -1,
          runId: runId,
          status: 0,
          editState: 'new',
          assigneeUserId: null,
        } as RunCaseType;
        targetCase.RunCases = [newRunCase];
      }
    });
  } else {
    keys.forEach((caseId) => {
      const targetCase = updatedTestCases.find((testCase) => testCase.id === caseId);
      if (!targetCase) {
        console.error('failed to find target case');
        return;
      }

      if (!targetCase.RunCases || targetCase.RunCases.length == 0) {
        // already excluded
      } else {
        if (targetCase.RunCases[0].editState === 'notChanged') {
          targetCase.RunCases[0].editState = 'deleted';
        } else if (targetCase.RunCases[0].editState === 'changed') {
          targetCase.RunCases[0].editState = 'deleted';
        } else if (targetCase.RunCases[0].editState === 'new') {
          targetCase.RunCases[0].editState = 'deleted';
        } else if (targetCase.RunCases[0].editState === 'deleted') {
          // do nothing
        }
      }
    });
  }

  return updatedTestCases;
}

// Only additions and removals: results and assignees save on their own, so a status here could overwrite a newer one.
async function updateRunCases(jwt: string, runId: number, testCases: CaseType[]) {
  const runCases: RunCaseType[] = [];
  testCases.forEach((itr) => {
    const editState = itr.RunCases?.[0]?.editState;
    if (itr.RunCases && (editState === 'new' || editState === 'deleted')) {
      runCases.push({
        id: itr.RunCases[0].id,
        caseId: itr.id,
        runId: runId,
        status: itr.RunCases[0].status,
        editState: itr.RunCases[0].editState,
        assigneeUserId: itr.RunCases[0].assigneeUserId ?? null,
        createdAt: '0',
        updatedAt: '0',
      });
    }
  });

  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(runCases),
  };

  const url = `${apiServer}/runcases/update?runId=${runId}`;
  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return await response.json();
  } catch (error: unknown) {
    logError('Error updating run cases:', error);
    throw error;
  }
}

async function fetchProjectCases(
  jwt: string,
  projectId: number,
  runId: number,
  search?: string,
  status?: string[],
  tag?: string[],
  assigneeUserId?: string
) {
  const queryParams = [`projectId=${projectId}&runId=${runId}`];

  if (search) {
    queryParams.push(`search=${search}`);
  }

  if (status && status.length > 0) {
    queryParams.push(`status=${status.join(',')}`);
  }

  if (tag && tag.length > 0) {
    queryParams.push(`tag=${tag.join(',')}`);
  }

  if (assigneeUserId !== undefined && assigneeUserId !== '') {
    queryParams.push(`assigneeUserId=${assigneeUserId}`);
  }

  const query = `?${queryParams.join('&')}`;

  const url = `${apiServer}/cases/byproject${query}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  const data = await response.json();
  return data;
}

async function setRunCaseResults(jwt: string, runId: number, runCaseIds: number[], status: number) {
  const response = await fetch(`${apiServer}/runcases/results?runId=${runId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ runCaseIds, status }),
  });
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
  return response.json();
}

// Step results of one run case (PUT/POST answer with the step's view).
async function runCaseStepsRequest(jwt: string, path: string, method = 'GET', body?: object) {
  const response = await fetch(`${apiServer}/runcases/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
  return response.json();
}

const fetchRunCaseSteps = (jwt: string, runCaseId: number): Promise<RunCaseStepView[]> =>
  runCaseStepsRequest(jwt, `${runCaseId}/steps`);

const setStepResult = (
  jwt: string,
  runCaseId: number,
  stepId: number,
  status: number
): Promise<{ step: RunCaseStepView; runCase: RunCaseType }> =>
  runCaseStepsRequest(jwt, `${runCaseId}/steps/${stepId}/result`, 'PUT', { status });

const ensureStep = (jwt: string, runCaseId: number, stepId: number): Promise<RunCaseStepView> =>
  runCaseStepsRequest(jwt, `${runCaseId}/steps/${stepId}`, 'POST');

async function assignRunCases(jwt: string, runId: number, runCaseIds: number[], assigneeUserId: number | null) {
  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({ runCaseIds, assigneeUserId }),
  };

  const url = `${apiServer}/runcases/assignee?runId=${runId}`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return await response.json();
  } catch (error: unknown) {
    logError('Error assigning run cases:', error);
    throw error;
  }
}

async function fetchProjectMembersForRun(jwt: string, projectId: string) {
  const url = `${apiServer}/members?projectId=${projectId}&includeOwner=true`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    // an auditor can't be given work
    const members: MemberType[] = await response.json();
    return members.filter((member) => member.User.role !== AUDITOR_ROLE);
  } catch (error: unknown) {
    logError('Error fetching project members:', error);
    return [];
  }
}

export {
  setRunCaseResults,
  fetchRunCaseSteps,
  setStepResult,
  ensureStep,
  fetchRun,
  fetchRuns,
  createRun,
  createRunWithCases,
  createRerun,
  signOffRun,
  reopenRun,
  fetchSignOff,
  updateRun,
  deleteRun,
  exportRun,
  exportRunList,
  openRunReport,
  fetchRunCases,
  changeStatus,
  includeExcludeTestCases,
  updateRunCases,
  fetchProjectCases,
  assignRunCases,
  fetchProjectMembersForRun,
};
