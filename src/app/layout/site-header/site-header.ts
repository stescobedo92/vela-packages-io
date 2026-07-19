import { Component, HostListener, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './site-header.html',
  styleUrl: './site-header.scss',
})
export class SiteHeader {
  protected readonly menuOpen = signal(false);
  protected query = '';

  constructor(private readonly router: Router) {}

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

  submitSearch(): void {
    const q = this.query.trim();
    this.closeMenu();
    void this.router.navigate(['/packages'], {
      queryParams: q ? { q } : {},
    });
  }
}
