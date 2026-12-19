import { UserType } from '@/types/user';
import Config from '@/config/config';
import { logError } from '@/utils/errorHandler';
const apiServer = Config.apiServer;

async function signUp(newUser: UserType) {
  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(newUser),
  };

  const url = `${apiServer}/users/signup`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const token = await response.json();
    return token;
  } catch (error: unknown) {
    logError('Error sign up:', error);
    throw error;
  }
}

async function signIn(signInUser: UserType) {
  const fetchOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(signInUser),
  };

  const url = `${apiServer}/users/signin`;

  try {
    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const token = await response.json();
    return token;
  } catch (error: unknown) {
    logError('Error sign in:', error);
    throw error;
  }
}

async function fetchSignupOpen(): Promise<boolean> {
  try {
    const response = await fetch(`${apiServer}/users/signup-open`, { cache: 'no-store' });
    if (!response.ok) {
      return false;
    }
    const data = await response.json();
    return data.open === true;
  } catch (error: unknown) {
    logError('Error checking sign-up:', error);
    return false;
  }
}

export { signUp, signIn, fetchSignupOpen };
