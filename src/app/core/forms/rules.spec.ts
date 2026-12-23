import { emailProblem, handleProblem, passwordProblem, websiteProblem } from './rules';

describe('account rules', () => {
  it('accepts the user names that the registry accepts', () => {
    for (const handle of ['ab', 'ana', 'ana-2', 'a'.repeat(39)]) expect(handleProblem(handle)).withContext(handle).toBeNull();
    for (const handle of ['', 'a', '1a', '-ab', 'ab-', 'a--b', 'Ana', 'a_b', 'a'.repeat(40)]) {
      expect(handleProblem(handle)).withContext(handle).not.toBeNull();
    }
  });

  it('refuses weak passwords and those that repeat the account', () => {
    expect(passwordProblem('correct horse battery')).toBeNull();
    for (const password of ['', 'short', 'aaaaaaaaaaaa', 'a'.repeat(257)]) expect(passwordProblem(password)).not.toBeNull();
    expect(passwordProblem('ana@example.test', 'ana', 'Ana@example.test')).not.toBeNull();
  });

  it('checks addresses', () => {
    expect(emailProblem('ana@example.test')).toBeNull();
    expect(emailProblem('ana@example')).not.toBeNull();
    expect(websiteProblem('')).toBeNull();
    expect(websiteProblem('https://ana.example.test')).toBeNull();
    expect(websiteProblem('javascript:alert(1)')).not.toBeNull();
  });
});
