'use client';
import { createContext, useState, useEffect, useCallback } from 'react';
import { addToast } from '@heroui/react';
import {
  isSignedIn as tokenIsSinedIn,
  isAdmin as tokenIsAdmin,
  isAuditor as tokenIsAuditor,
  isProjectOnwer as tokenIsProjectOnwer,
  isProjectManager as tokenIsProjectManager,
  isProjectDeveloper as tokenIsProjectDeveloper,
  isProjectReporter as tokenIsProjectReporter,
  checkSignInPage as tokenCheckSignInPage,
  fetchMyRoles,
} from './token';
import { logError } from './errorHandler';
import { ProjectRoleType, TokenContextType, TokenType } from '@/types/user';
import { TokenProps } from '@/types/user';
import { useRouter, usePathname } from '@/src/i18n/routing';
import { BRAND } from '@/config/brand';
import Config from '@/config/config';
const LOCAL_STORAGE_KEY = `${BRAND.prefix}-auth-token`;

function storeTokenToLocalStorage(token: TokenType) {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(token));
}

function removeTokenFromLocalStorage() {
  localStorage.removeItem(LOCAL_STORAGE_KEY);
}

const defaultContext = {
  token: {
    access_token: '',
    expires_at: 0,
    user: null,
  },
  isSignedIn: () => false,
  isAdmin: () => false,
  isAuditor: () => false,
  isProjectOwner: () => {
    return false;
  },
  isProjectManager: () => {
    return false;
  },
  isProjectDeveloper: () => {
    return false;
  },
  isProjectReporter: () => {
    return false;
  },
  refreshProjectRoles: () => {},
  setToken: () => {},
  storeTokenToLocalStorage,
  removeTokenFromLocalStorage,
  toastMessages: { needSignedIn: '', sessionExpired: '', actionFailed: '' },
};
const TokenContext = createContext<TokenContextType>(defaultContext);

const TokenProvider = ({ toastMessages, locale, children }: TokenProps) => {
  const router = useRouter();
  const pathname = usePathname();

  const [hasRestoreFinished, setHasRestoreFinished] = useState(false);
  const [token, setToken] = useState<TokenType>({
    access_token: '',
    expires_at: 0,
    user: null,
  });
  const [memberships, setMemberships] = useState<ProjectRoleType[]>([]);
  // an auditor is a member only to see the project: no role, so every edit control is off
  const projectRoles = tokenIsAuditor(token) ? [] : memberships;

  const isSignedIn = () => {
    return tokenIsSinedIn(token);
  };

  const isAdmin = () => {
    return tokenIsAdmin(token);
  };

  const isAuditor = () => {
    return tokenIsAuditor(token);
  };

  const isProjectOwner = (projectId: number) => {
    return tokenIsProjectOnwer(projectRoles, projectId);
  };

  const isProjectManager = (projectId: number) => {
    return tokenIsProjectManager(projectRoles, projectId);
  };

  const isProjectDeveloper = (projectId: number) => {
    return tokenIsProjectDeveloper(projectRoles, projectId);
  };

  const isProjectReporter = (projectId: number) => {
    return tokenIsProjectReporter(projectRoles, projectId);
  };

  const refreshProjectRoles = useCallback(async () => {
    if (!hasRestoreFinished || !token?.access_token || token.user?.mustChangePassword) {
      return;
    }

    try {
      const data = await fetchMyRoles(token.access_token);
      setMemberships(data);
    } catch (error: unknown) {
      logError('Error fetching project roles', error);
    }
  }, [hasRestoreFinished, token?.access_token, token.user?.mustChangePassword]);

  const tokenContext = {
    token,
    projectRoles,
    isSignedIn,
    isAdmin,
    isAuditor,
    isProjectOwner,
    isProjectManager,
    isProjectDeveloper,
    isProjectReporter,
    setToken,
    refreshProjectRoles,
    storeTokenToLocalStorage,
    removeTokenFromLocalStorage,
    toastMessages: toastMessages ?? defaultContext.toastMessages,
  };

  const restoreTokenFromLocalStorage = () => {
    const tokenString = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (tokenString) {
      const restoredToken = JSON.parse(tokenString);
      setToken(restoredToken);
    }
    setHasRestoreFinished(true);
  };

  useEffect(() => {
    restoreTokenFromLocalStorage();
  }, []);

  useEffect(() => {
    if (!hasRestoreFinished) {
      return;
    }

    const ret = tokenCheckSignInPage(token, pathname);
    if (!ret.ok) {
      if (ret.reason === 'notoken') {
        if (toastMessages) {
          addToast({
            title: 'Error',
            description: toastMessages.needSignedIn,
            color: 'danger',
          });
        }
      } else if (ret.reason === 'expired') {
        if (toastMessages) {
          addToast({
            title: 'Error',
            description: toastMessages.sessionExpired,
            color: 'danger',
          });
        }
      }

      router.push(ret.redirectPath, { locale: locale });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hasRestoreFinished]);

  // A 401 on an API request that carried a token means it was revoked, expired or its user is gone.
  useEffect(() => {
    const originalFetch = window.fetch;
    window.fetch = async (input, init) => {
      const response = await originalFetch(input, init);
      if (response.status === 401) {
        const request = input instanceof Request ? input : null;
        const url = request ? request.url : String(input);
        const auth = new Headers(init?.headers ?? request?.headers).get('Authorization');
        const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
        // only end the session if the 401 was for the token we hold now, not one replaced while this request was out
        if (
          auth &&
          url.startsWith(Config.apiServer) &&
          stored &&
          auth === `Bearer ${JSON.parse(stored).access_token}`
        ) {
          removeTokenFromLocalStorage();
          setToken({ access_token: '', expires_at: 0, user: null });
          if (toastMessages) {
            addToast({ title: 'Error', description: toastMessages.sessionExpired, color: 'danger' });
          }
          router.push('/account/signin', { locale: locale });
        }
      }
      return response;
    };
    return () => {
      window.fetch = originalFetch;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toastMessages, locale]);

  useEffect(() => {
    refreshProjectRoles();
  }, [refreshProjectRoles]);

  return <TokenContext.Provider value={tokenContext}>{children}</TokenContext.Provider>;
};

export { TokenContext };
export default TokenProvider;
