import { commandsFor } from './commands';

describe('commands', () => {
  it('always name the registry they were copied from', () => {
    const source = 'https://packages.example.test/v3/index.json';
    const commands = commandsFor(source);
    expect(commands.add('acme.math', '1.0.0')).toBe(`vela package add acme.math@1.0.0 --source ${source}`);
    expect(commands.trust('ab12')).toBe(`vela package trust --source ${source} --fingerprint ab12`);
    expect(commands.manifest('acme.math', '1.0.0')).toBe(`[dependencies]\nacme.math = { version = "1.0.0", source = "${source}" }`);
    for (const command of [commands.restore('a', '1.0.0'), commands.search('a'), commands.login(), commands.push('a', '1.0.0')]) {
      expect(command).toContain(`--source ${source}`);
    }
  });

  it('never have a key as an argument', () => {
    expect(commandsFor('https://packages.example.test/v3/index.json').login()).toBe('vela package login --source https://packages.example.test/v3/index.json');
  });
});
