import Config from '@/config/config';
import { CaseTableRowType } from '@/types/case';
import {
  PlanCaseRowType,
  PlanDetailType,
  PlanListRowType,
  PlanOverviewType,
  PlanQueryType,
  PlanType,
  QueryInput,
} from '@/types/plan';
const apiServer = Config.apiServer;

export const formatPlanId = (id: number) => `TP-${id}`;

/** One API call; throws on failure (a 400 with the server's reason). */
async function call<T>(jwt: string, method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${apiServer}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    // a 400 is the user's own mistake: show the server's reason; anything else keeps the status (401 handling reads it)
    const reason = response.status === 400 && data?.error ? data.error : `HTTP error! Status: ${response.status}`;
    throw new Error(reason, { cause: response.status });
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const fetchPlans = (jwt: string, projectId: string) =>
  call<PlanListRowType[]>(jwt, 'GET', `/plans?projectId=${projectId}`);

export const createPlan = (jwt: string, projectId: string, body: { title: string; description: string }) =>
  call<PlanType>(jwt, 'POST', `/plans?projectId=${projectId}`, body);

export const fetchPlan = (jwt: string, planId: string) => call<PlanDetailType>(jwt, 'GET', `/plans/${planId}`);

export const fetchPlanOverview = (jwt: string, planId: string) =>
  call<PlanOverviewType>(jwt, 'GET', `/plans/${planId}/overview`);

export const updatePlan = (jwt: string, planId: number, body: { title: string; description: string }) =>
  call<PlanType>(jwt, 'PUT', `/plans/${planId}`, body);

export const deletePlan = (jwt: string, planId: number) => call<undefined>(jwt, 'DELETE', `/plans/${planId}`);

export const duplicatePlan = (jwt: string, planId: number) => call<PlanType>(jwt, 'POST', `/plans/${planId}/duplicate`);

export const fetchPlanCases = async (jwt: string, planId: string, search = '') =>
  (await call<{ cases: PlanCaseRowType[] }>(jwt, 'GET', `/plans/${planId}/cases?search=${encodeURIComponent(search)}`))
    .cases;

export const addQuery = (jwt: string, planId: string, query: QueryInput) =>
  call<PlanQueryType>(jwt, 'POST', `/plans/${planId}/queries`, query);

export const updateQuery = (jwt: string, planId: string, queryId: number, query: QueryInput) =>
  call<PlanQueryType>(jwt, 'PUT', `/plans/${planId}/queries/${queryId}`, query);

export const deleteQuery = (jwt: string, planId: string, queryId: number) =>
  call<undefined>(jwt, 'DELETE', `/plans/${planId}/queries/${queryId}`);

export const previewQuery = async (jwt: string, projectId: string, query: QueryInput) =>
  (await call<{ cases: CaseTableRowType[] }>(jwt, 'POST', `/plans/preview-query?projectId=${projectId}`, query)).cases;
