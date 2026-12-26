'use client';
import { useContext, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Chip,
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
import { ChevronDown, ChevronRight, Copy, Download, ShieldCheck } from 'lucide-react';
import { fetchUsers } from '../AdminPage';
import ChangesDialog from './ChangesDialog';
import PageHeader from '@/components/PageHeader';
import { tableLook } from '@/components/tableLook';
import { groupEvents } from '@/utils/groupEvents';
import { TokenContext } from '@/utils/TokenProvider';
import {
  actionKind,
  changedFields,
  exportAuditLog,
  fetchAuditLog,
  showValue,
  verifyAuditChain,
} from '@/utils/auditControl';
import { fetchArchivedProjects, fetchProjects } from '@/utils/projectsControl';
import { logError } from '@/utils/errorHandler';
import type { AuditEventType, AuditFilters, AuditLogMessages, AuditPage } from '@/types/audit';
import type { UserType } from '@/types/user';

type Props = { messages: AuditLogMessages };

const NO_PAGE: AuditPage = { events: [], total: 0, page: 1, pageSize: 50 };
const MAX_CHANGES = 200;
const KIND_LOOKS = {
  added: { color: 'success' },
  removed: { color: 'danger', className: 'text-danger-700 dark:text-danger-600' },
  other: { color: 'default' },
} as const;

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
  const [data, setData] = useState<AuditPage>(NO_PAGE);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [users, setUsers] = useState<UserType[]>([]);
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; checked: number; firstBrokenId: string | null }>();

  const [shownEvent, setShownEvent] = useState<AuditEventType>();
  // groups are open until closed; one is known by its first event
  const [closedGroups, setClosedGroups] = useState<string[]>([]);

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
    if ((filters.action ?? '') === action) return;
    const timer = setTimeout(() => {
      setFilters((f) => ({ ...f, action }));
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [action, filters.action]);

  useEffect(() => {
    if (!canRead) return;
    let isStale = false; // an older answer can come back after a newer one
    fetchAuditLog(jwt, filters, page).then(
      (answer) => {
        if (isStale) return;
        setData(answer);
        setStatus('ready');
      },
      (e: unknown) => {
        if (isStale) return;
        // never the rows of an older filter under a newer one
        setData(NO_PAGE);
        setStatus('failed');
        failed('Error fetching audit log', e);
      }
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

  const clearFilters = () => {
    setFilters({});
    setAction('');
    setPage(1);
  };
  const isFiltered = action !== '' || Object.values(filters).some(Boolean);

  const toggleGroup = (id: string) =>
    setClosedGroups((closed) => (closed.includes(id) ? closed.filter((c) => c !== id) : [...closed, id]));
  const rows = groupEvents(data.events).flatMap(({ events }) => {
    const isOpen = !closedGroups.includes(events[0].id);
    return (isOpen ? events : events.slice(0, 1)).map((event, i) => ({
      id: event.id,
      event,
      isOpen,
      isGrouped: events.length > 1,
      groupSize: i === 0 && events.length > 1 ? events.length : 0,
    }));
  });

  const copy = async (requestId: string) => {
    try {
      // missing on a plain-HTTP address other than localhost
      await navigator.clipboard.writeText(requestId);
      addToast({ title: 'Success', color: 'success', description: messages.copied });
    } catch {
      addToast({ title: 'Warning', color: 'warning', description: `${messages.copyFailed} ${requestId}` });
    }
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
    <div className="mx-auto w-full max-w-7xl grow px-6 pt-6 pb-10">
      <PageHeader
        title={messages.auditLog}
        chip={
          status === 'ready' && (
            <Chip size="sm" variant="flat">
              {data.total}
            </Chip>
          )
        }
        actions={
          <>
            <Button size="sm" variant="bordered" startContent={<ShieldCheck size={16} />} onPress={handleVerify}>
              {messages.verifyChain}
            </Button>
            <Button size="sm" color="primary" startContent={<Download size={16} />} onPress={handleExport}>
              {messages.exportCsv}
            </Button>
          </>
        }
      />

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

      <div className="mb-4 grid grid-cols-2 items-center gap-2 rounded-xl border border-divider bg-content1 p-3 md:grid-cols-3 xl:grid-cols-6">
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
        <Button
          size="sm"
          variant="light"
          className="justify-self-start"
          isDisabled={!isFiltered}
          onPress={clearFilters}
        >
          {messages.clear}
        </Button>
      </div>

      <Table
        isCompact
        aria-label={messages.auditLog}
        classNames={tableLook}
        bottomContent={
          data.total > data.pageSize && (
            <div className="flex w-full justify-center p-3">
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
        <TableBody
          emptyContent={{ loading: ' ', ready: messages.noEvents, failed: messages.loadFailed }[status]}
          items={rows}
        >
          {({ id, event, isOpen, isGrouped, groupSize }) => (
            <TableRow key={id}>
              <TableCell
                className={`whitespace-nowrap ${isGrouped ? 'shadow-[inset_3px_0_0_hsl(var(--heroui-default-500))]' : ''}`}
              >
                {new Date(event.occurredAt).toLocaleString()}
                {groupSize > 0 && (
                  <Button
                    size="sm"
                    variant="light"
                    className="-ms-2 flex h-6 px-2 text-xs text-default-500"
                    startContent={isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    aria-expanded={isOpen}
                    onPress={() => toggleGroup(id)}
                  >
                    {messages.groupCount.replace('{count}', String(groupSize))}
                  </Button>
                )}
              </TableCell>
              <TableCell>{event.actorLabel}</TableCell>
              <TableCell>
                <Chip size="sm" variant="flat" {...KIND_LOOKS[actionKind(event.action)]}>
                  {event.action}
                </Chip>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {event.entityType}
                {event.entityId !== null && ` #${event.entityId}`}
              </TableCell>
              <TableCell>
                {event.projectId !== null && (
                  <div className="max-w-40 truncate" title={projectNames.get(event.projectId)}>
                    {projectNames.get(event.projectId) ?? `#${event.projectId}`}
                  </div>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap font-mono text-xs">
                {event.requestId && (
                  <>
                    <span title={event.requestId}>{event.requestId.slice(0, 8)}…</span>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="light"
                      aria-label={messages.copyRequestId}
                      onPress={() => copy(event.requestId ?? '')}
                    >
                      <Copy size={14} />
                    </Button>
                  </>
                )}
              </TableCell>
              <TableCell className="min-w-48 text-xs">
                <span className="line-clamp-2 wrap-anywhere">{changesText(event)}</span>
                {(event.before || event.after) && (
                  <Button
                    size="sm"
                    variant="light"
                    className="-ms-2 h-6 px-2 text-xs text-link"
                    onPress={() => setShownEvent(event)}
                  >
                    {messages.viewChanges}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {shownEvent && <ChangesDialog event={shownEvent} onClose={() => setShownEvent(undefined)} messages={messages} />}
    </div>
  );
}
