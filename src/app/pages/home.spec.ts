import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PackageSummary, Site } from '../core/api/models';
import { RegistryClient } from '../core/api/registry-client';
import { APP_CONFIG } from '../core/config/app-config';
import { Home } from './home';

const SITE = { sourceUrl: 'https://packages.example.test/v3/index.json', tufRootFingerprint: 'ab12' } as Site;

const newest = (id: string, version: string, verified: boolean) =>
  ({ id, version, verified, owners: [], tags: [], targets: [], kind: 'library', totalDownloads: 0 }) as unknown as PackageSummary;

describe('front page of a registry server', () => {
  function commands(...items: PackageSummary[]): string | undefined {
    const client = {
      site: () => of(SITE),
      stats: () => of({ packages: 1, versions: 1, downloadsLast30Days: 0 }),
      search: () => of({ total: items.length, items }),
      iconUrl: () => null,
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: APP_CONFIG, useValue: { feed: 'server', staticFeedUrl: '' } },
        { provide: RegistryClient, useValue: client },
      ],
    });
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.term-card pre')?.textContent?.trim();
  }

  const trust = `vela package trust --source ${SITE.sourceUrl} --fingerprint ab12`;

  it('takes its example from an id that is reserved for its owner, not from the newest upload', () => {
    expect(commands(newest('mallory.pwn', '1.0.0', false), newest('acme.math', '1.2.0', true))).toBe(
      `${trust}\nvela package add "acme.math@^1.2.0" --source ${SITE.sourceUrl}`,
    );
  });

  it('only sets up the registry when no package fits', () => {
    expect(commands(newest('mallory.pwn', '1.0.0', false), newest('acme.beta', '1.0.0-rc.1', true))).toBe(trust);
  });
});
