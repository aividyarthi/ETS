'use client';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  addToast,
} from '@heroui/react';
import { MoreVertical, Plus, Search } from 'lucide-react';
import dayjs from 'dayjs';
import { useCrumbs, useItemRef } from '../ProjectKeyProvider';
import PlanDialog from './PlanDialog';
import { createPlan, deletePlan, duplicatePlan, fetchPlans, updatePlan } from './plansControl';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import PageHeader from '@/components/PageHeader';
import { tableLook } from '@/components/tableLook';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import { LocaleCodeType } from '@/types/locale';
import { PlanListRowType, PlansMessages } from '@/types/plan';

type Props = { projectId: string; locale: LocaleCodeType; messages: PlansMessages };

export default function PlansPage({ projectId, locale, messages }: Props) {
  const context = useContext(TokenContext);
  const itemRef = useItemRef();
  const crumbs = useCrumbs({ label: messages.planList });
  const canEdit = context.isProjectDeveloper(Number(projectId));
  const [plans, setPlans] = useState<PlanListRowType[]>([]);
  const [filter, setFilter] = useState('');
  const [dialog, setDialog] = useState<{ open: boolean; editing: PlanListRowType | null }>({
    open: false,
    editing: null,
  });
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const failed = (error: unknown) => {
    logError('Plan action failed', error);
    addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
  };

  const load = useCallback(async () => {
    if (!context.isSignedIn()) return;
    try {
      setPlans(await fetchPlans(context.token.access_token, projectId));
    } catch (error: unknown) {
      logError('Error fetching plans', error);
    }
  }, [context, projectId]);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const term = filter.trim().toLowerCase();
    return term ? plans.filter((p) => p.title.toLowerCase().includes(term)) : plans;
  }, [plans, filter]);

  const onSubmit = async (title: string, description: string) => {
    try {
      const jwt = context.token.access_token;
      if (dialog.editing) await updatePlan(jwt, dialog.editing.id, { title, description });
      else await createPlan(jwt, projectId, { title, description });
      setDialog({ open: false, editing: null });
      await load();
    } catch (error: unknown) {
      failed(error);
    }
  };

  const onAction = async (key: string, plan: PlanListRowType) => {
    if (key === 'edit') setDialog({ open: true, editing: plan });
    else if (key === 'delete') setDeletingId(plan.id);
    else if (key === 'duplicate') {
      try {
        await duplicatePlan(context.token.access_token, plan.id);
        addToast({ title: messages.planCopied, color: 'success' });
        await load();
      } catch (error: unknown) {
        failed(error);
      }
    }
  };

  const onConfirmDelete = async () => {
    if (deletingId === null) return;
    try {
      await deletePlan(context.token.access_token, deletingId);
      setDeletingId(null);
      await load();
    } catch (error: unknown) {
      failed(error);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl grow px-6 pt-6 pb-10">
      <PageHeader
        title={messages.planList}
        crumbs={crumbs}
        actions={
          <Button
            startContent={<Plus size={16} />}
            size="sm"
            color="primary"
            isDisabled={!canEdit}
            onPress={() => setDialog({ open: true, editing: null })}
          >
            {messages.newPlan}
          </Button>
        }
      />
      <Input
        size="sm"
        variant="bordered"
        className="mb-4 max-w-xs"
        aria-label={messages.filterByTitle}
        placeholder={messages.filterByTitle}
        startContent={<Search size={14} />}
        value={filter}
        onValueChange={setFilter}
        isClearable
        onClear={() => setFilter('')}
      />

      <Table isCompact aria-label="Plans table" classNames={tableLook}>
        <TableHeader>
          <TableColumn key="id">{messages.id}</TableColumn>
          <TableColumn key="title">{messages.title}</TableColumn>
          <TableColumn key="caseCount">{messages.cases}</TableColumn>
          <TableColumn key="openRunCount">{messages.openRuns}</TableColumn>
          <TableColumn key="lastRunAt">{messages.lastRun}</TableColumn>
          <TableColumn key="actions" align="center">
            {messages.actions}
          </TableColumn>
        </TableHeader>
        <TableBody emptyContent={messages.noPlansFound} items={shown}>
          {(plan) => (
            <TableRow key={plan.id}>
              <TableCell className="whitespace-nowrap">{itemRef('TP', plan.number)}</TableCell>
              <TableCell>
                <Link href={`/projects/${projectId}/plans/${plan.id}`} locale={locale} className={NextUiLinkClasses}>
                  {plan.title}
                </Link>
                {plan.description && (
                  <div className="text-xs text-default-500 truncate max-w-md">{plan.description}</div>
                )}
              </TableCell>
              <TableCell>{plan.caseCount}</TableCell>
              <TableCell>{plan.openRunCount}</TableCell>
              <TableCell>
                {plan.lastRunAt ? dayjs(plan.lastRunAt).format('YYYY/MM/DD HH:mm') : messages.never}
              </TableCell>
              <TableCell>
                <Dropdown>
                  <DropdownTrigger>
                    <Button isIconOnly radius="full" size="sm" variant="light" aria-label={`plan ${plan.id} actions`}>
                      <MoreVertical size={16} />
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu
                    aria-label="plan actions"
                    disabledKeys={canEdit ? [] : ['edit', 'duplicate', 'delete']}
                    onAction={(key) => onAction(String(key), plan)}
                  >
                    <DropdownItem key="edit">{messages.edit}</DropdownItem>
                    <DropdownItem key="duplicate">{messages.duplicate}</DropdownItem>
                    <DropdownItem key="delete" className="text-danger-600">
                      {messages.delete}
                    </DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <PlanDialog
        isOpen={dialog.open}
        editing={dialog.editing}
        onCancel={() => setDialog({ open: false, editing: null })}
        onSubmit={onSubmit}
        messages={messages}
      />
      <DeleteConfirmDialog
        isOpen={deletingId !== null}
        onCancel={() => setDeletingId(null)}
        onConfirm={onConfirmDelete}
        closeText={messages.close}
        confirmText={messages.areYouSure}
        deleteText={messages.delete}
      />
    </div>
  );
}
