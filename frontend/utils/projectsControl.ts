import { logError } from '@/utils/errorHandler';
import Config from '@/config/config';
const apiServer = Config.apiServer;

/**
 * fetch projects (public and user own projects)
 */
async function fetchProjects(jwt: string) {
  const url = `${apiServer}/projects`;

  // Throws on failure: the caller keeps its empty list (a 401 is redirected by TokenProvider).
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

  return response.json();
}

/**
 * fetch project
 */
async function fetchProject(jwt: string, projectId: number) {
  const url = `${apiServer}/projects/${projectId}`;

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

/**
 * fetch projects (user own projects)
 */
async function fetchMyProjects(jwt: string) {
  const url = `${apiServer}/projects?onlyUserProjects=true`;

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

/** The server refused the key; the message says why, for the person. */
export class ProjectKeyError extends Error {}

async function saveError(response: Response) {
  // the key is the only field the server checks with these answers
  const reason =
    response.status === 400 || response.status === 409 ? (await response.json().catch(() => null))?.error : null;
  return typeof reason === 'string' ? new ProjectKeyError(reason) : new Error(`HTTP error! Status: ${response.status}`);
}

/**
 * Create project
 */
async function createProject(jwt: string, name: string, key: string, detail: string, isPublic: boolean) {
  const newProjectData = {
    name,
    key,
    detail,
    isPublic,
  };

  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(newProjectData),
  };

  const url = `${apiServer}/projects`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw await saveError(response);
    }
    const data = await response.json();
    return data;
  } catch (error: unknown) {
    logError('Error creating new project:', error);
    throw error;
  }
}

/**
 * Update project
 */
async function updateProject(
  jwt: string,
  projectId: number,
  name: string,
  key: string,
  detail: string,
  isPublic: boolean
) {
  const updatedProjectData = {
    name,
    key,
    detail,
    isPublic,
  };

  const fetchOptions = {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(updatedProjectData),
  };

  const url = `${apiServer}/projects/${projectId}`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw await saveError(response);
    }
    const data = await response.json();
    return data;
  } catch (error: unknown) {
    logError('Error updating project:', error);
    throw error;
  }
}

/**
 * fetch archived projects (user own projects, all of them for an administrator)
 */
async function fetchArchivedProjects(jwt: string) {
  const response = await fetch(`${apiServer}/projects?archived=true`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }

  return response.json();
}

async function send(jwt: string, method: string, path: string, failure: string) {
  try {
    const response = await fetch(`${apiServer}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
  } catch (error: unknown) {
    logError(failure, error);
    throw error;
  }
}

const archiveProject = (jwt: string, projectId: number) =>
  send(jwt, 'DELETE', `/projects/${projectId}`, 'Error archiving project:');

const restoreProject = (jwt: string, projectId: number) =>
  send(jwt, 'POST', `/projects/${projectId}/restore`, 'Error restoring project:');

/** The IDs of the projects the caller starred. */
async function fetchStarred(jwt: string): Promise<number[]> {
  const response = await fetch(`${apiServer}/projects/starred`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
  });
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
  return response.json();
}

async function setStar(jwt: string, projectId: number, isStarred: boolean): Promise<void> {
  const response = await fetch(`${apiServer}/projects/${projectId}/star`, {
    method: isStarred ? 'PUT' : 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
  });
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
}

export {
  fetchStarred,
  setStar,
  fetchProject,
  fetchProjects,
  fetchMyProjects,
  fetchArchivedProjects,
  createProject,
  updateProject,
  archiveProject,
  restoreProject,
};
