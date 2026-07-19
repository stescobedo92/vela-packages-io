import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PackageService } from '../../core/services/package.service';
import { PackageCard } from '../../shared/components/package-card/package-card';
import { CompactNumberPipe } from '../../shared/pipes/format-number.pipe';

@Component({
  selector: 'app-home',
  imports: [FormsModule, RouterLink, PackageCard, CompactNumberPipe],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly packages = inject(PackageService);
  private readonly router = inject(Router);

  protected query = '';
  protected readonly trending = this.packages.trending;
  protected readonly recent = this.packages.recentlyUpdated;
  protected readonly stats = this.packages.getStats();

  search(): void {
    const q = this.query.trim();
    void this.router.navigate(['/packages'], { queryParams: q ? { q } : {} });
  }
}
