import { commandsFor, compatibleWith, shortAdd } from './commands';

describe('commands', () => {
  it('always name the registry they were copied from', () => {
    const source = 'https://packages.example.test/v3/index.json';
    const commands = commandsFor(source);
    expect(commands.add('acme.math', '1.0.0')).toBe(`vela package add acme.math@1.0.0 --source ${source}`);
    expect(commands.trust('ab12')).toBe(`vela package trust --source ${source} --fingerprint ab12`);
    expect(commands.manifest('acme.math', '1.0.0')).toBe(`[dependencies]\nacme.math = { version = "1.0.0", source = "${source}" }`);
    expect(commands.manifest('acme.math', '^1.0.0')).toContain('acme.math = { version = "^1.0.0", ');
    for (const command of [commands.restore('a', '1.0.0'), commands.search('a'), commands.login(), commands.push('a', '1.0.0')]) {
      expect(command).toContain(`--source ${source}`);
    }
  });

  it('quote a range, because cmd.exe removes a bare ^ and would ask for one exact version', () => {
    const range = compatibleWith('1.0.0');
    expect(shortAdd('acme.math', range)).toBe('vela package add "acme.math@^1.0.0"');
    expect(commandsFor('https://packages.example.test/v3/index.json').add('acme.math', range)).toBe(
      'vela package add "acme.math@^1.0.0" --source https://packages.example.test/v3/index.json',
    );
  });

  it('never have a key as an argument', () => {
    expect(commandsFor('https://packages.example.test/v3/index.json').login()).toBe('vela package login --source https://packages.example.test/v3/index.json');
  });
});
