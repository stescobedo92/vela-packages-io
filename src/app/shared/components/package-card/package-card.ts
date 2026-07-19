import { Component, Input, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { VelaPackage } from '../../../core/models/package.model';
import { PackageService } from '../../../core/services/package.service';
import { CompactNumberPipe } from '../../pipes/format-number.pipe';
import { RelativeDatePipe } from '../../pipes/relative-date.pipe';
import { PackageIcon } from '../package-icon/package-icon';

@Component({
  selector: 'app-package-card',
  imports: [RouterLink, CompactNumberPipe, RelativeDatePipe, PackageIcon],
  templateUrl: './package-card.html',
  styleUrl: './package-card.scss',
})
export class PackageCard {
  @Input({ required: true }) package!: VelaPackage;

  private readonly packages = inject(PackageService);

  version(): string {
    return this.packages.latestVersion(this.package);
  }
}
