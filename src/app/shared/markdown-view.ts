import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input } from '@angular/core';
import { renderMarkdown } from '../core/markdown/render-markdown';

/** Shows Markdown from a publisher. `renderMarkdown` decides what is allowed; this only places the nodes. */
@Component({
  selector: 'app-markdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: { class: 'markdown', '(click)': 'follow($event)' },
})
export class MarkdownView {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly source = input.required<string>();
  readonly repositoryUrl = input<string | null>(null);
  readonly idPrefix = input('readme-');

  constructor() {
    effect(() => {
      this.element.replaceChildren(
        renderMarkdown(this.source(), {
          repositoryUrl: this.repositoryUrl(),
          idPrefix: this.idPrefix(),
        }),
      );
    });
  }

  /** Links inside the document scroll to their heading; the router never sees them. */
  protected follow(event: MouseEvent): void {
    const link = (event.target as Element).closest('a');
    const href = link?.getAttribute('href');
    if (!href?.startsWith('#')) return;
    event.preventDefault();
    const heading = this.element.ownerDocument.getElementById(href.slice(1));
    if (!heading || !this.element.contains(heading)) return;
    heading.scrollIntoView();
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}
