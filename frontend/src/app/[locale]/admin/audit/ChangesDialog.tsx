import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { showValue } from '@/utils/auditControl';
import type { AuditEventType, AuditLogMessages } from '@/types/audit';

type Props = { event: AuditEventType; onClose: () => void; messages: AuditLogMessages };

/** Everything an event holds, never cut: a field that is on one side only shows as — on the other. */
export default function ChangesDialog({ event, onClose, messages }: Props) {
  const before = event.before ?? {};
  const after = event.after ?? {};
  const fields = Object.keys({ ...before, ...after });

  return (
    <Modal isOpen size="4xl" scrollBehavior="inside" onOpenChange={onClose}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.changes}
          <span className="text-sm font-normal text-default-500 wrap-anywhere">
            {event.action} · {event.actorLabel} · {new Date(event.occurredAt).toLocaleString()}
          </span>
        </ModalHeader>
        <ModalBody>
          <dl className="space-y-4 text-sm">
            {fields.map((field) => (
              <div key={field}>
                <dt className="mb-1 font-medium">{field}</dt>
                <dd className="grid gap-2 sm:grid-cols-2">
                  {[
                    { label: messages.before, value: before[field] },
                    { label: messages.after, value: after[field] },
                  ].map(({ label, value }) => (
                    <div key={label} className="min-w-0 rounded-md border border-divider bg-content2 p-2">
                      <div className="text-xs text-default-500">{label}</div>
                      <div className="whitespace-pre-wrap wrap-anywhere">{showValue(value)}</div>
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
