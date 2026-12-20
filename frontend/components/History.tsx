'use client';

import { useContext, useEffect, useState } from 'react';
import { Button, Spinner, addToast } from '@heroui/react';
import { TokenContext } from '@/utils/TokenProvider';
import { fetchHistory } from '@/utils/auditControl';
import { logError } from '@/utils/errorHandler';
import type { AuditEventType, HistoryEntityType, HistoryMessages } from '@/types/audit';

const MAX_LENGTH = 200;

type Props = {
  entityType: HistoryEntityType;
  entityId?: number;
  messages: HistoryMessages;
};

const show = (value: unknown) =>
  value === null || value === undefined ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

function ChangedField({
  field,
  before,
  after,
  messages,
}: {
  field: string;
  before: unknown;
  after: unknown;
  messages: HistoryMessages;
}) {
  const [expanded, setExpanded] = useState(false);
  const [from, to] = [show(before), show(after)];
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

export default function History({ entityType, entityId, messages }: Props) {
  const context = useContext(TokenContext);
  const [events, setEvents] = useState<AuditEventType[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    async function load() {
      if (!entityId || !context.isSignedIn()) return;
      setIsLoading(true);
      try {
        setEvents(await fetchHistory(context.token.access_token, entityType, entityId));
      } catch (error: unknown) {
        logError('Error fetching history', error);
        addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [context, entityType, entityId]);

  if (isLoading) return <Spinner size="sm" />;
  if (!events.length) return <div className="text-default-500">{messages.noHistory}</div>;

  return (
    <ul className="flex flex-col gap-3">
      {events.map((event) => (
        <li key={event.id} className="border-b border-default-200 pb-2">
          <div className="text-xs text-default-500">
            {new Date(event.occurredAt).toLocaleString()} · {event.actorLabel}
          </div>
          <div className="font-medium">{label(event.action, messages)}</div>
          {/* creates and deletes carry a whole snapshot; only updates list fields */}
          {event.before && event.after && (
            <ul className="text-sm text-default-600">
              {Object.keys(event.before).map((field) => (
                <ChangedField
                  key={field}
                  field={field}
                  before={event.before?.[field]}
                  after={event.after?.[field]}
                  messages={messages}
                />
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
