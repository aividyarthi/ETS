function isValidEmail(email: string) {
  const validRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*$/;
  if (email.match(validRegex)) {
    return true;
  } else {
    return false;
  }
}

function isValidPassword(password: string) {
  if (password.length >= 12) {
    return true;
  } else {
    return false;
  }
}

// The server counts an auditor's last day in UTC
const todayUtc = () => new Date().toISOString().slice(0, 10);

/** A YYYY-MM-DD date (empty when nothing is picked), today or later. */
const isValidAccessUntil = (date: string) => date >= todayUtc();

export { isValidEmail, isValidPassword, isValidAccessUntil, todayUtc };
