import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ALLOW_UNSIGNED_POSIX, ALLOW_UNSIGNED_POWERSHELL, PACK, commandsFor, compatibleWith } from '../core/commands';
import { SiteInfo } from '../core/site';
import { Command } from '../shared/command';
import { Failure } from '../shared/failure';

const ID = 'acme.math';
const VERSION = '1.0.0';

@Component({
  selector: 'app-docs',
  imports: [RouterLink, Command, Failure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './docs.html',
  styleUrl: './docs.scss',
})
export class Docs {
  protected readonly info = inject(SiteInfo);

  /** Until the registry answers, commands of the usual length keep the room; the style sheet hides them from everybody. */
  protected readonly pending = computed(() => !this.info.site() && !this.info.error());
  private readonly usualSource = new URL('v3/index.json', inject(DOCUMENT).baseURI).href;

  protected readonly commands = computed(() => {
    const pending = this.pending();
    const commands = pending ? commandsFor(this.usualSource) : this.info.commands();
    const fingerprint = pending ? '0'.repeat(64) : this.info.fingerprint();
    return (
      commands && {
        trust: fingerprint ? commands.trust(fingerprint) : null,
        makeDefault: commands.makeDefault(),
        search: commands.search('math'),
        add: commands.add(ID, compatibleWith(VERSION)),
        manifest: commands.manifest(ID, compatibleWith(VERSION)),
        login: commands.login(),
        push: commands.push(ID, VERSION),
      }
    );
  });

  protected readonly pack = PACK;
  protected readonly posix = ALLOW_UNSIGNED_POSIX;
  protected readonly powerShell = ALLOW_UNSIGNED_POWERSHELL;
  protected readonly create = `vela new package ${ID}\ncd ${ID}`;
  protected readonly library = `fn math_double(value: Int) -> Int {
    return value * 2;
}`;
  protected readonly use = `include vela.core;
include ${ID} as math;

fn main() -> Int {
    print(math.double(21));
    return 0;
}`;
  protected readonly manifest = `[package]
name = "${ID}"
version = "${VERSION}"
kind = "source-library"
summary = "Vector and matrix math"
authors = "Acme"
license = "MIT"
tags = "math, vectors"
repository_url = "https://github.com/acme/vela-math"
release_notes = "First version."`;
}
