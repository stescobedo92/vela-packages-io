import { HttpEventType } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, LOCALE_ID, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AccountClient } from '../core/api/account-client';
import { ApiError } from '../core/api/api-error';
import { describeError } from '../core/api/error-text';
import { RegistryClient } from '../core/api/registry-client';
import { ArchiveError, ArchiveProblem, ArchiveSummary, readArchive } from '../core/archive/read-archive';
import { Session } from '../core/auth/session';
import { PACK } from '../core/commands';
import { SiteInfo } from '../core/site';
import { Command } from '../shared/command';
import { FileSizePipe, fileSize } from '../shared/format';
import { Icon } from '../shared/icon';
import { KIND_LABELS } from '../shared/labels';

const CONTRIBUTING = 'https://github.com/stescobedo92/vela-packages-io/blob/HEAD/registry/README.md';

const ARCHIVE_PROBLEMS: Readonly<Record<ArchiveProblem, string>> = {
  'not-an-archive': $localize`This is not a Vela package. Choose the .vpkg file that "vela package pack" wrote to the artifacts folder.`,
  'no-manifest': $localize`This archive has no vpkg.json. Create it with "vela package pack", not with a ZIP tool.`,
  'bad-manifest': $localize`The vpkg.json of this archive cannot be read. Pack the project again.`,
};

interface Chosen {
  readonly file: File;
  readonly archive: ArchiveSummary;
  /** Null when it could not be checked. */
  readonly exists: boolean | null;
}

@Component({
  selector: 'app-upload',
  imports: [NgTemplateOutlet, RouterLink, FileSizePipe, Command, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upload.html',
  styleUrl: './upload.scss',
})
export class Upload {
  private readonly account = inject(AccountClient);
  private readonly client = inject(RegistryClient);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
  protected readonly info = inject(SiteInfo);
  protected readonly session = inject(Session);

  protected readonly chosen = signal<Chosen | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly over = signal(false);
  /** Percentage sent, or null while nothing is being sent. */
  protected readonly progress = signal<number | null>(null);
  protected readonly published = signal<{ id: string; version: string } | null>(null);

  protected readonly kind = computed(() => {
    const kind = this.chosen()?.archive.kind ?? '';
    return (KIND_LABELS as Record<string, string>)[kind] ?? kind;
  });

  protected readonly pack = PACK;
  protected readonly contributing = CONTRIBUTING;
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('input');
  private readonly review = viewChild<ElementRef<HTMLElement>>('review');
  private readonly result = viewChild<ElementRef<HTMLElement>>('result');

  constructor() {
    // The header only asks the server when somebody signed in before; here the answer decides what is shown.
    this.session.ensure().subscribe({ error: () => undefined });
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    const files = event.dataTransfer?.files;
    if (files && files.length > 1) {
      this.problem.set($localize`Drop one file at a time.`);
    } else if (files?.length) {
      void this.choose(files[0]);
    }
  }

  protected async choose(file: File | undefined): Promise<void> {
    // The same file can be chosen again after packing it again.
    const input = this.input()?.nativeElement;
    if (!file) return;
    this.problem.set(null);
    this.chosen.set(null);
    this.published.set(null);

    const limit = this.info.site()?.maxPackageBytes;
    if (limit && file.size > limit) {
      const [size, most] = [file.size, limit].map((bytes) => fileSize(bytes, this.locale));
      this.problem.set(
        $localize`This file has ${size}:SIZE: and the registry accepts at most ${most}:LIMIT:. Leave out files that the package does not need.`,
      );
    } else {
      try {
        const archive = await readArchive(file);
        this.client
          .version(archive.id, archive.version)
          .pipe(
            map(() => true),
            catchError((error: ApiError) => of(error.status === 404 ? false : null)),
          )
          .subscribe((exists) => {
            this.chosen.set({ file, archive, exists });
            setTimeout(() => this.review()?.nativeElement.focus());
          });
      } catch (error) {
        this.problem.set(ARCHIVE_PROBLEMS[error instanceof ArchiveError ? error.problem : 'not-an-archive']);
      }
    }
    if (input) input.value = '';
  }

  protected cancel(): void {
    this.chosen.set(null);
    this.problem.set(null);
  }

  protected publish(): void {
    const chosen = this.chosen();
    if (!chosen || this.progress() !== null) return;
    this.problem.set(null);
    this.progress.set(0);
    this.account.push(chosen.file).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.progress.set(Math.round((100 * event.loaded) / event.total));
        } else if (event.type === HttpEventType.Response) {
          const { id, version } = event.body ?? chosen.archive;
          this.progress.set(null);
          this.chosen.set(null);
          this.published.set({ id, version });
          setTimeout(() => this.result()?.nativeElement.focus());
        }
      },
      error: (cause: unknown) => {
        this.progress.set(null);
        const error = ApiError.from(cause);
        if (error.code === 'unauthenticated') {
          void this.router.navigate(['/login'], { queryParams: { returnUrl: '/upload' } });
          return;
        }
        this.problem.set(describeError(error));
      },
    });
  }
}
