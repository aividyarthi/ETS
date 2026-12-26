import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { showValue } from '@/utils/auditControl';
import type { AuditEventType, AuditLogMessages } from '@/types/audit';

type Props = { event: AuditEventType; onClose: () => void; messages: AuditLogMessages };

/** Everything an event holds, never cut. A side without the field gets no box: — means a recorded null. */
export default function ChangesDialog({ event, onClose, messages }: Props) {
  const before: Record<string, unknown> = event.before ?? {};
  const after: Record<string, unknown> = event.after ?? {};
  const fields = Object.keys({ ...before, ...after });

  return (
    <Modal isOpen size="4xl" scrollBehavior="inside" onOpenChange={onClose}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.changes}
          <span className="text-sm font-normal text-default-500 wrap-anywhere">
            {event.action} · {event.actorLabel} · {new Date(event.occurredAt).toLocaleString()}
          </span>
          {event.requestId && (
            <span className="text-sm font-normal text-default-500 wrap-anywhere">
              {messages.requestId}: {event.requestId}
            </span>
          )}
        </ModalHeader>
        <ModalBody>
          <dl className="space-y-4 text-sm">
            {fields.map((field) => (
              <div key={field}>
                <dt className="mb-1 font-medium">{field}</dt>
                <dd className="grid gap-2 sm:grid-cols-2">
                  {[
                    { label: messages.before, side: before },
                    { label: messages.after, side: after },
                  ]
                    .filter(({ side }) => field in side)
                    .map(({ label, side }) => (
                      <div key={label} className="min-w-0 rounded-md border border-divider bg-content2 p-2">
                        <div className="text-xs text-default-500">{label}</div>
                        <div className="whitespace-pre-wrap wrap-anywhere">
                          {side[field] === '' ? '""' : showValue(side[field])}
                        </div>
                      </div>
                    ))}
                </dd>
              </div>
            ))}
          </dl>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {messages.close}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
