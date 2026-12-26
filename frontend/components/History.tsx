'use client';

import { useContext, useEffect, useState } from 'react';
import { Button, Input, Select, SelectItem, Spinner, addToast } from '@heroui/react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { TokenContext } from '@/utils/TokenProvider';
import { changedFields, fetchHistory, showField, userIdsIn } from '@/utils/auditControl';
import { findUser } from '@/utils/usersControl';
import { logError } from '@/utils/errorHandler';
import type { AuditEventType, HistoryEntityType, HistoryMessages } from '@/types/audit';

const MAX_LENGTH = 200;
// a short list is read at a glance
const FILTERS_FROM = 10;

const KINDS = {
  added: { Icon: Plus, look: 'bg-primary text-primary-foreground' },
  removed: { Icon: Trash2, look: 'bg-danger-600 text-white dark:bg-danger-300' },
  other: { Icon: Pencil, look: 'bg-default-200 text-foreground' },
};
const ADDED = ['create', 'add', 'clone', 'duplicate', 'import'];
const REMOVED = ['delete', 'remove', 'revoke'];

function kindOf(action: string): keyof typeof KINDS {
  const verb = action.split('.')[1];
  return ADDED.includes(verb) ? 'added' : REMOVED.includes(verb) ? 'removed' : 'other';
}

type Props = {
  entityType: HistoryEntityType;
  entityId?: number;
  messages: HistoryMessages;
  /** Change it after a save to load the new events. */
  refreshKey?: unknown;
};

function ChangedField({
  field,
  before,
  after,
  messages,
  users,
}: {
  field: string;
  before: unknown;
  after: unknown;
  messages: HistoryMessages;
  users: Map<number, string>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [from, to] = [before, after].map((v) => showField(field, v, messages.values, users));
  const long = from.length > MAX_LENGTH || to.length > MAX_LENGTH;
  const cut = (text: string) => (!expanded && text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text);
  return (
    <li className="whitespace-pre-wrap break-words">
      {`${field}: ${cut(from)} → ${cut(to)}`}
      {long && (
        <Button size="sm" variant="light" className="ml-1 h-6 min-w-0 px-2" onPress={() => setExpanded(!expanded)}>
          {expanded ? messages.showLess : messages.showMore}
        </Button>
      )}
    </li>
  );
}

/** The changed fields to list; the tester is the event's actor, already shown. */
const fieldsOf = (event: AuditEventType) => changedFields(event).filter(([field]) => field !== 'testedByUserId');

function label(action: string, messages: HistoryMessages) {
  const [entity, verb] = action.split('.');
  return messages.actions[entity]?.[verb] ?? action;
}

export default function History({ entityType, entityId, messages, refreshKey }: Props) {
  const context = useContext(TokenContext);
  const [events, setEvents] = useState<AuditEventType[]>([]);
  const [users, setUsers] = useState(new Map<number, string>());
  const [isLoading, setIsLoading] = useState(false);
  const [text, setText] = useState('');
  const [person, setPerson] = useState('');

  // another record: its predecessor's events go at once; a refresh keeps them until the new ones arrive
  useEffect(() => {
    setEvents([]);
    setText('');
    setPerson('');
  }, [entityType, entityId]);

  useEffect(() => {
    let isStale = false;
    async function load() {
      if (!entityId || !context.isSignedIn()) return;
      setIsLoading(true);
      try {
        const jwt = context.token.access_token;
        const found = await fetchHistory(jwt, entityType, entityId);
        const names = await Promise.all(
          Array.from(new Set(found.flatMap(userIdsIn))).map(async (id): Promise<[number, string][]> => {
            try {
              return [[id, (await findUser(jwt, id)).username]];
            } catch (error: unknown) {
              logError('Error fetching user', error);
              return [];
            }
          })
        );
        if (isStale) return;
        setUsers(new Map(names.flat()));
        setEvents(found);
      } catch (error: unknown) {
        if (isStale) return;
        logError('Error fetching history', error);
        addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      } finally {
        if (!isStale) setIsLoading(false);
      }
    }
    load();
    return () => {
      isStale = true;
    };
  }, [context, entityType, entityId, refreshKey]);

  if (isLoading && !events.length) return <Spinner size="sm" />;
  if (!events.length) return <div className="text-default-500">{messages.noHistory}</div>;

  const canFilter = events.length >= FILTERS_FROM;
  const term = text.trim().toLowerCase();
  const people = Array.from(new Set(events.map((event) => event.actorLabel))).sort();
  // a refresh can drop a person's last event
  const chosen = people.includes(person) ? person : '';
  const matches = (event: AuditEventType) =>
    (!chosen || event.actorLabel === chosen) &&
    (!term ||
      [
        label(event.action, messages),
        event.actorLabel,
        ...fieldsOf(event).map(([field, before, after]) =>
          [field, ...[before, after].map((v) => showField(field, v, messages.values, users))].join(' ')
        ),
      ].some((part) => part.toLowerCase().includes(term)));
  const shown = canFilter ? events.filter(matches) : events;

  return (
    <div className="flex flex-col gap-4">
      {canFilter && (
        <div className="flex flex-wrap gap-2">
          <Input
            size="sm"
            variant="bordered"
            className="max-w-xs"
            aria-label={messages.filter}
            placeholder={messages.filter}
            startContent={<Search size={14} />}
            value={text}
            onValueChange={setText}
          />
          <Select
            size="sm"
            variant="bordered"
            className="max-w-52"
            aria-label={messages.person}
            items={[{ key: '', name: messages.allPeople }, ...people.map((name) => ({ key: name, name }))]}
            selectedKeys={[chosen]}
            disallowEmptySelection
            onSelectionChange={(keys) => setPerson(String(Array.from(keys)[0]))}
          >
            {({ key, name }) => <SelectItem key={key}>{name}</SelectItem>}
          </Select>
        </div>
      )}
      {!shown.length && <div className="text-default-500">{messages.noMatches}</div>}
      <ul className="flex flex-col">
        {shown.map((event) => {
          const kind = kindOf(event.action);
          const { Icon, look } = KINDS[kind];
          const fields = fieldsOf(event);
          return (
            <li key={event.id} className="group flex gap-3">
              <div className="flex flex-col items-center" aria-hidden="true">
                <div data-kind={kind} className={`mt-2 shrink-0 rounded-full p-2 ${look}`}>
                  <Icon size={14} />
                </div>
                <div className="w-px grow bg-default-300 group-last:hidden" />
              </div>
              <div className="mb-3 min-w-0 grow rounded-lg border border-divider bg-content1 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <div className="min-w-0 wrap-anywhere">
                    <span className="font-medium">{label(event.action, messages)}</span>{' '}
                    <span className="text-sm text-default-500">
                      {messages.by} {event.actorLabel}
                    </span>
                  </div>
                  <time className="text-xs text-default-500" dateTime={event.occurredAt}>
                    {new Date(event.occurredAt).toLocaleString()}
                  </time>
                </div>
                {fields.length > 0 && (
                  <ul className="mt-1 text-sm text-default-600">
                    {fields.map(([field, before, after]) => (
                      <ChangedField
                        key={field}
                        field={field}
                        before={before}
                        after={after}
                        messages={messages}
                        users={users}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
