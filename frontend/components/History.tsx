'use client';

import { useContext, useEffect, useState } from 'react';
import { Button, Spinner, addToast } from '@heroui/react';
import { TokenContext } from '@/utils/TokenProvider';
import { changedFields, fetchHistory, showField, userIdsIn } from '@/utils/auditControl';
import { findUser } from '@/utils/usersControl';
import { logError } from '@/utils/errorHandler';
import type { AuditEventType, HistoryEntityType, HistoryMessages } from '@/types/audit';

const MAX_LENGTH = 200;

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

function label(action: string, messages: HistoryMessages) {
  const [entity, verb] = action.split('.');
  return messages.actions[entity]?.[verb] ?? action;
}

export default function History({ entityType, entityId, messages, refreshKey }: Props) {
  const context = useContext(TokenContext);
  const [events, setEvents] = useState<AuditEventType[]>([]);
  const [users, setUsers] = useState(new Map<number, string>());
  const [isLoading, setIsLoading] = useState(false);

  // another record: its predecessor's events go at once; a refresh keeps them until the new ones arrive
  useEffect(() => setEvents([]), [entityType, entityId]);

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

  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => (
        <li key={event.id} className="border-b border-default-200 pb-2">
          <div className="text-xs text-default-500">
            {new Date(event.occurredAt).toLocaleString()} · {event.actorLabel}
          </div>
          <div className="font-medium">{label(event.action, messages)}</div>
          <ul className="text-sm text-default-600">
            {changedFields(event)
              // the tester is the event's actor, already shown above
              .filter(([field]) => field !== 'testedByUserId')
              .map(([field, before, after]) => (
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
        </li>
      ))}
    </ul>
  );
}
