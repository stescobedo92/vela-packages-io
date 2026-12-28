import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

const SITE = 'Vela Packages';

/** Writes the browser title: what the page is about first, then the site. */
@Injectable({ providedIn: 'root' })
export class SiteTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly document = inject(DOCUMENT);
  private opened?: string;

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.set(this.buildTitle(snapshot));
    const [path] = snapshot.url.split(/[?#]/);
    this.opened ??= path;
    if (path !== this.opened) this.forgetOpenedPage();
  }

  set(page: string | undefined): void {
    this.title.setTitle(page ? `${page} | ${SITE}` : SITE);
  }

  /**
   * On GitHub Pages the HTML says which page it is (scripts/pages-html.mjs). When the visitor goes on to another page that is
   * no longer true, and phones share the canonical address instead of the one in the address bar.
   */
  private forgetOpenedPage(): void {
    this.document.head.querySelectorAll('link[rel="canonical"], meta[name="robots"], meta[property^="og:"]').forEach((tag) => tag.remove());
  }
}
