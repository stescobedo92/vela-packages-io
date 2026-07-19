import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PackageService } from '../../core/services/package.service';
import { CompactNumberPipe } from '../../shared/pipes/format-number.pipe';

@Component({
  selector: 'app-stats',
  imports: [RouterLink, CompactNumberPipe],
  templateUrl: './stats.html',
  styleUrl: './stats.scss',
})
export class Stats {
  private readonly packages = inject(PackageService);

  protected readonly stats = this.packages.getStats();
  protected readonly top = this.packages.trending;
  protected readonly owners = this.packages.getOwners();
}
