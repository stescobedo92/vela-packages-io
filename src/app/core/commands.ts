/** The commands of the `vela` CLI that the pages show. The contract with the CLI fixes their form. */

/**
 * Commands for one registry. They always name it: the reader may have another registry as the default, and a command
 * must never send a package or a key somewhere else.
 */
export function commandsFor(source: string) {
  const from = ` --source ${source}`;
  return {
    /** Optional, once per computer: afterwards the other commands work without `--source`. */
    makeDefault: () => `vela package source ${source}`,
    trust: (fingerprint: string) => `vela package trust${from} --fingerprint ${fingerprint}`,
    add: (id: string, range: string) => `${shortAdd(id, range)}${from}`,
    restore: (id: string, version: string) =>
      `vela package restore ${id} --version ${version}${from}`,
    search: (text: string) => `vela package search ${text}${from}`,
    /** It asks for the key: other users of a computer can read the arguments of a command, and shells remember them. */
    login: () => `vela package login${from}`,
    push: (id: string, version: string) =>
      `vela package push artifacts/${id}.${version}.vpkg${from}`,
    /** What `add` writes to vela.toml. */
    manifest: (id: string, range: string) =>
      `[dependencies]\n${id} = { version = "${range}", source = "${source}" }`,
  };
}

export type Commands = ReturnType<typeof commandsFor>;

/**
 * Enough for people who made this registry their default. A range is quoted: cmd.exe removes a bare `^`, and the
 * command would then ask for one exact version.
 */
export const shortAdd = (id: string, range: string) =>
  `vela package add ${range.includes('^') ? `"${id}@${range}"` : `${id}@${range}`}`;

/** The versions compatible with this one, so that `vela package update` finds fixes. */
export const compatibleWith = (version: string) => `^${version}`;

export const PACK = 'vela package pack';

/** An unsigned source needs this in the shell that restores and in the one that builds. */
export const ALLOW_UNSIGNED_POWERSHELL = '$env:VELA_ALLOW_UNSIGNED = "1"';
export const ALLOW_UNSIGNED_POSIX = 'export VELA_ALLOW_UNSIGNED=1';
