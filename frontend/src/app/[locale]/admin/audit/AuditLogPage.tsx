'use client';
import { useContext, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Input,
  Pagination,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  addToast,
} from '@heroui/react';
import { fetchUsers } from '../AdminPage';
import { TokenContext } from '@/utils/TokenProvider';
import { changedFields, exportAuditLog, fetchAuditLog, showValue, verifyAuditChain } from '@/utils/auditControl';
import { fetchArchivedProjects, fetchProjects } from '@/utils/projectsControl';
import { logError } from '@/utils/errorHandler';
import type { AuditEventType, AuditFilters, AuditLogMessages, AuditPage } from '@/types/audit';
import type { UserType } from '@/types/user';

type Props = { messages: AuditLogMessages };

const MAX_CHANGES = 200;

function changesText(event: AuditEventType) {
  // a failed sign-in has no actor: the typed email is only in its details
  const details = event.action === 'auth.sign_in_failed' ? Object.entries(event.after ?? {}) : [];
  const text = [
    ...details.map(([field, value]) => `${field}: ${showValue(value)}`),
    ...changedFields(event).map(([field, before, after]) => `${field}: ${showValue(before)} → ${showValue(after)}`),
  ].join('; ');
  return text.length > MAX_CHANGES ? `${text.slice(0, MAX_CHANGES)}…` : text;
}

export default function AuditLogPage({ messages }: Props) {
  const tokenContext = useContext(TokenContext);
  const [filters, setFilters] = useState<AuditFilters>({});
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditPage>({ events: [], total: 0, page: 1, pageSize: 50 });
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [users, setUsers] = useState<UserType[]>([]);
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; checked: number; firstBrokenId: string | null }>();

  const isAdmin = tokenContext.isAdmin();
  // an auditor sees the events of its own projects
  const canRead = isAdmin || tokenContext.isAuditor();
  const jwt = tokenContext.token.access_token;
  const failed = (message: string, error: unknown) => {
    logError(message, error);
    addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });
  };

  useEffect(() => {
    if (!canRead) return;
    // an auditor's list has its archived projects already
    Promise.all([fetchProjects(jwt), isAdmin ? fetchArchivedProjects(jwt) : []]).then(
      (lists) => setProjects(lists.flat()),
      (e: unknown) => logError('Error fetching projects', e)
    );
    // the person filter: an auditor may not list staff
    if (isAdmin) fetchUsers(jwt).then(setUsers, (e: unknown) => logError('Error fetching users', e));
  }, [canRead, isAdmin, jwt]);

  // the action box is applied after typing stops
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.action === action ? f : { ...f, action }));
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [action]);

  useEffect(() => {
    if (!canRead) return;
    let isStale = false; // an older answer can come back after a newer one
    fetchAuditLog(jwt, filters, page).then(
      (answer) => !isStale && setData(answer),
      (e: unknown) => !isStale && failed('Error fetching audit log', e)
    );
    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead, jwt, filters, page]);

  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const setFilter = (key: keyof AuditFilters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const handleVerify = async () => {
    try {
      setVerifyResult(await verifyAuditChain(jwt));
    } catch (e: unknown) {
      failed('Error verifying audit chain', e);
    }
  };
  const handleExport = async () => {
    try {
      await exportAuditLog(jwt, filters);
    } catch (e: unknown) {
      failed('Error exporting audit log', e);
    }
  };

  // anyone else gets the empty page, as on /admin; the server refuses them anyway
  if (!canRead) return null;

  return (
    <div className="container mx-auto max-w-6xl pt-16 px-6 grow">
      <div className="w-full p-3 flex items-center justify-between">
        <h3 className="font-bold">{messages.auditLog}</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="bordered" onPress={handleVerify}>
            {messages.verifyChain}
          </Button>
          <Button size="sm" color="primary" onPress={handleExport}>
            {messages.exportCsv}
          </Button>
        </div>
      </div>

      {verifyResult && (
        <Alert
          className="mb-3"
          color={verifyResult.ok ? 'success' : 'danger'}
          title={
            verifyResult.ok
              ? messages.chainIntact.replace('{count}', String(verifyResult.checked))
              : messages.chainBroken.replace('{id}', String(verifyResult.firstBrokenId))
          }
        />
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
        <Input
          size="sm"
          type="date"
          label={messages.from}
          value={filters.from ?? ''}
          onValueChange={(v) => setFilter('from', v)}
        />
        <Input
          size="sm"
          type="date"
          label={messages.to}
          value={filters.to ?? ''}
          onValueChange={(v) => setFilter('to', v)}
        />
        <Select
          size="sm"
          label={messages.project}
          selectedKeys={filters.projectId ? [filters.projectId] : []}
          onSelectionChange={(keys) => setFilter('projectId', keys === 'all' ? '' : String(Array.from(keys)[0] ?? ''))}
        >
          {projects.map((p) => (
            <SelectItem key={String(p.id)}>{p.name}</SelectItem>
          ))}
        </Select>
        {isAdmin && (
          <Select
            size="sm"
            label={messages.actor}
            selectedKeys={filters.actorId ? [filters.actorId] : []}
            onSelectionChange={(keys) => setFilter('actorId', keys === 'all' ? '' : String(Array.from(keys)[0] ?? ''))}
          >
            {users.map((u) => (
              <SelectItem key={String(u.id)}>{u.username}</SelectItem>
            ))}
          </Select>
        )}
        <Input
          size="sm"
          label={messages.action}
          placeholder={messages.actionPlaceholder}
          value={action}
          onValueChange={setAction}
        />
      </div>

      <Table
        aria-label={messages.auditLog}
        bottomContent={
          data.total > data.pageSize && (
            <div className="flex w-full justify-center">
              <Pagination showControls page={page} total={Math.ceil(data.total / data.pageSize)} onChange={setPage} />
            </div>
          )
        }
      >
        <TableHeader>
          <TableColumn>{messages.time}</TableColumn>
          <TableColumn>{messages.actor}</TableColumn>
          <TableColumn>{messages.action}</TableColumn>
          <TableColumn>{messages.entity}</TableColumn>
          <TableColumn>{messages.project}</TableColumn>
          <TableColumn>{messages.requestId}</TableColumn>
          <TableColumn>{messages.changes}</TableColumn>
        </TableHeader>
        <TableBody emptyContent={messages.noEvents} items={data.events}>
          {(event) => (
            <TableRow key={event.id}>
              <TableCell className="whitespace-nowrap">{new Date(event.occurredAt).toLocaleString()}</TableCell>
              <TableCell>{event.actorLabel}</TableCell>
              <TableCell>{event.action}</TableCell>
              <TableCell className="whitespace-nowrap">
                {event.entityType}
                {event.entityId !== null && ` #${event.entityId}`}
              </TableCell>
              <TableCell>
                {event.projectId === null ? '' : (projectNames.get(event.projectId) ?? `#${event.projectId}`)}
              </TableCell>
              <TableCell className="font-mono text-xs">{event.requestId ?? ''}</TableCell>
              <TableCell className="text-xs break-all">{changesText(event)}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
