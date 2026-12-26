'use client';
import { useContext, useEffect, useState, type KeyboardEvent } from 'react';
import { Button, Input, Kbd, Modal, ModalContent } from '@heroui/react';
import { Search } from 'lucide-react';
import { useRouter } from '@/src/i18n/routing';
import type { LocaleCodeType } from '@/types/locale';
import type { SearchMessages, SearchResult } from '@/types/search';
import { logError } from '@/utils/errorHandler';
import { mayLeave } from '@/utils/formGuard';
import { fetchSearch } from '@/utils/searchControl';
import { TokenContext } from '@/utils/TokenProvider';

const MIN_LENGTH = 2;
const MAX_LENGTH = 100;
const LIST_ID = 'search-results';
const optionId = (index: number) => `search-result-${index}`;

/** When the field appears; the dialog then leaves the focus where it is. */
const focus = (field: HTMLInputElement | null) => field?.focus();

type Props = {
  messages: SearchMessages;
  locale: LocaleCodeType;
  /** Called when a result opens. */
  onLeave: () => void;
};

/** Only while signed in: what one person typed and found goes away with their session. */
export default function SearchBox(props: Props) {
  return useContext(TokenContext).isSignedIn() ? <SignedInSearch {...props} /> : null;
}

/** The search button of the header and its box; Ctrl+K or Cmd+K opens it from anywhere. */
function SignedInSearch({ messages, locale, onLeave }: Props) {
  const context = useContext(TokenContext);
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  // the answer keeps its question: an answer to another text is never shown or opened
  const [answer, setAnswer] = useState<{ term: string; found: SearchResult | null }>();
  const [chosen, setChosen] = useState(0);
  const term = text.trim();

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'k')
        return;
      event.preventDefault(); // the browser's own Ctrl+K
      // an open dialog may hold unsaved input
      if (!document.querySelector('[aria-modal="true"]')) setIsOpen(true);
    };
    // true: before a field that keeps its keys to itself
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const jwt = context.token?.access_token;
  useEffect(() => {
    if (!isOpen || term.length < MIN_LENGTH) return;
    let isStale = false;
    const show = (found: SearchResult | null) => {
      if (isStale) return;
      setAnswer({ term, found });
      setChosen(0);
    };
    const timer = setTimeout(() => {
      fetchSearch(jwt, term).then(show, (error: unknown) => {
        logError('Error searching', error);
        show(null);
      });
    }, 250);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [isOpen, term, jwt]);

  const current = term.length >= MIN_LENGTH && answer?.term === term ? answer : undefined;
  const found = current?.found;
  const groups = found
    ? [
        { label: messages.projects, hits: found.projects.map((hit) => ({ ...hit, href: `/projects/${hit.id}/home` })) },
        {
          label: messages.searchCases,
          hits: found.cases.map((hit) => ({
            ...hit,
            href: `/projects/${hit.projectId}/folders/${hit.folderId}/cases/${hit.id}`,
          })),
        },
        {
          label: messages.searchPlans,
          hits: found.plans.map((hit) => ({ ...hit, href: `/projects/${hit.projectId}/plans/${hit.id}` })),
        },
        {
          label: messages.searchRuns,
          hits: found.runs.map((hit) => ({ ...hit, href: `/projects/${hit.projectId}/runs/${hit.id}` })),
        },
      ].filter(({ hits }) => hits.length > 0)
    : [];
  const all = groups.flatMap(({ hits }) => hits);
  const status =
    term.length < MIN_LENGTH
      ? messages.searchHint
      : !current
        ? ''
        : !found
          ? messages.searchFailed
          : all.length === 0
            ? messages.searchNothing
            : messages.searchCount.replace('{count}', String(all.length));

  const close = () => {
    setIsOpen(false);
    setText('');
    setAnswer(undefined);
  };
  const open = (href: string) => {
    if (!mayLeave(href)) return;
    close();
    onLeave();
    router.push(href, { locale });
  };
  const choose = (index: number) => {
    setChosen(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    // the field keeps its keys to itself, so the dialog never hears Esc
    if (event.key === 'Escape') return close();
    if (all.length === 0) return;
    if (event.key === 'ArrowDown') choose((chosen + 1) % all.length);
    else if (event.key === 'ArrowUp') choose((chosen + all.length - 1) % all.length);
    else if (event.key === 'Enter') open(all[chosen].href);
    else return;
    event.preventDefault();
  };

  return (
    <>
      <Button
        size="sm"
        variant="flat"
        aria-label={messages.search}
        className="min-w-0 px-2 text-default-500 lg:w-56 lg:justify-start"
        startContent={<Search size={16} aria-hidden="true" />}
        onPress={() => setIsOpen(true)}
      >
        <span className="hidden grow text-start lg:inline">{messages.search}</span>
        <Kbd className="hidden lg:inline-block">Ctrl K</Kbd>
      </Button>
      <Modal
        isOpen={isOpen}
        onOpenChange={(next) => !next && close()}
        aria-label={messages.search}
        placement="top"
        size="xl"
        hideCloseButton
        disableAnimation
      >
        <ModalContent>
          <Input
            ref={focus}
            size="lg"
            className="p-2"
            role="combobox"
            aria-label={messages.search}
            aria-expanded={all.length > 0}
            aria-controls={LIST_ID}
            aria-autocomplete="list"
            aria-activedescendant={all.length > 0 ? optionId(chosen) : undefined}
            autoComplete="off"
            maxLength={MAX_LENGTH}
            placeholder={messages.search}
            startContent={<Search size={18} className="text-default-500" aria-hidden="true" />}
            value={text}
            onValueChange={setText}
            onKeyDown={onKeyDown}
          />
          <p
            role="status"
            className={status && all.length === 0 ? 'px-4 pt-1 pb-4 text-sm text-default-500' : 'sr-only'}
          >
            {status}
          </p>
          <div id={LIST_ID} role="listbox" aria-label={messages.search} className="max-h-[60vh] overflow-y-auto">
            {groups.map(({ label, hits }) => (
              <div key={label} role="group" aria-label={label} className="px-2 pb-2">
                <div className="px-2 py-1 text-xs font-semibold text-default-500" aria-hidden="true">
                  {label}
                </div>
                {hits.map((hit) => {
                  const index = all.indexOf(hit);
                  return (
                    // the keys are handled in the text field, which keeps the focus
                    <div
                      key={hit.id}
                      id={optionId(index)}
                      role="option"
                      aria-selected={index === chosen}
                      className={`flex cursor-pointer items-baseline gap-3 rounded-medium px-2 py-2 text-sm ${
                        index === chosen ? 'bg-default-100' : ''
                      }`}
                      onMouseMove={() => index !== chosen && setChosen(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => open(hit.href)}
                    >
                      <span className="shrink-0 whitespace-nowrap text-default-500">{hit.ref}</span>
                      <span className="line-clamp-2 min-w-0 grow wrap-anywhere">{hit.title}</span>
                      {hit.title !== hit.projectName && (
                        <span className="hidden max-w-40 shrink-0 truncate text-xs text-default-500 sm:block">
                          {hit.projectName}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </ModalContent>
      </Modal>
    </>
  );
}
