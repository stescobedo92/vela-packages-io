import { of, throwError } from 'rxjs';
import { ApiError } from '../api/api-error';
import { PasswordAgain } from './password-again';

describe('PasswordAgain', () => {
  const answer = (password: PasswordAgain, status: number, code: string) =>
    password.watch(throwError(() => new ApiError(status, code))).subscribe({ error: () => undefined });

  function asked(): PasswordAgain {
    const password = new PasswordAgain();
    answer(password, 403, 'password_required');
    password.value.set('secret');
    return password;
  }

  it('sends and requires nothing until the registry asks', () => {
    const password = new PasswordAgain();
    expect(password.problem()).toBe(false);
    expect(password.sent()).toBeUndefined();
    answer(password, 403, 'password_required');
    expect(password.asked()).toBeTrue();
    expect(password.problem()).toBeTruthy();
    password.value.set('secret');
    expect(password.problem()).toBe(false);
    expect(password.sent()).toBe('secret');
  });

  it('forgets the password once the registry accepted it, whatever happened next', () => {
    const done = asked();
    done.watch(of(null)).subscribe();
    expect([done.asked(), done.value()]).toEqual([false, '']);
    for (const [status, code] of [[400, 'invalid_code'], [404, 'not_found'], [409, 'conflict'], [401, 'unauthenticated']] as const) {
      const password = asked();
      answer(password, status, code);
      expect([password.asked(), password.value()]).withContext(code).toEqual([false, '']);
    }
  });

  it('keeps the field while the password may still be needed', () => {
    for (const [status, code] of [[400, 'invalid_credentials'], [429, 'rate_limited'], [0, 'offline'], [502, 'server_error']] as const) {
      const password = asked();
      answer(password, status, code);
      expect([password.asked(), password.value()]).withContext(code).toEqual([true, 'secret']);
    }
  });
});
