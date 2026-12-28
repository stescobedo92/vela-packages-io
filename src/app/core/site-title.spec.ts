import { TestBed } from '@angular/core/testing';
import { RouterStateSnapshot } from '@angular/router';
import { SiteTitle } from './site-title';

describe('SiteTitle', () => {
  const visit = (url: string) => TestBed.inject(SiteTitle).updateTitle({ url, root: { children: [], data: {} } } as unknown as RouterStateSnapshot);
  const tags = () => document.head.querySelectorAll('[data-test]').length;

  beforeEach(() => {
    document.head.insertAdjacentHTML(
      'beforeend',
      '<link rel="canonical" href="https://example.test/packages/acme.math" data-test><meta property="og:title" content="acme.math" data-test><meta name="robots" content="noindex" data-test>',
    );
  });
  afterEach(() => document.head.querySelectorAll('[data-test]').forEach((tag) => tag.remove()));

  it('keeps what the HTML says about the page that was opened', () => {
    visit('/packages/acme.math');
    visit('/packages/acme.math?tab=versions#usage');
    expect(tags()).toBe(3);
  });

  it('forgets it on another page, so that nobody shares the address of the first one', () => {
    visit('/packages/acme.math');
    visit('/packages/acme.text');
    expect(tags()).toBe(0);
  });
});
