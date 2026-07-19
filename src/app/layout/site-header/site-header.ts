import { Component, HostListener, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PackageService } from '../../core/services/package.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {
  private readonly router = inject(Router);
  private readonly packages = inject(PackageService);
  protected readonly theme = inject(ThemeService);

  protected readonly menuOpen = signal(false);
  protected query = '';

  @HostListener('window:resize')
  onResize(): void {
    if (window.innerWidth >= 900) {
      this.menuOpen.set(false);
    }
  }

  toggleMenu(): void {
    this.menuOpen.update((v) => !v);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  toggleTheme(): void {
    this.theme.toggle();
  }

  submitSearch(event?: Event): void {
    event?.preventDefault();
    const form =
      (event?.currentTarget as HTMLFormElement | null) ??
      (event?.target as HTMLElement | null)?.closest('form');
    const input = form?.elements?.namedItem('q') as HTMLInputElement | null;
    const q = (input?.value ?? this.query).trim();
    this.query = q;

    this.closeMenu();
    this.packages.resetFilters();
    this.packages.patchFilters({ query: q });
    void this.router.navigate(['/packages'], {
      queryParams: q ? { q } : {},
    });
  }
}
