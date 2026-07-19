import { Component, Input } from '@angular/core';
import { PackageType } from '../../../core/models/package.model';

@Component({
  selector: 'app-package-icon',
  templateUrl: './package-icon.html',
  styleUrl: './package-icon.scss',
})
export class PackageIcon {
  /** @deprecated Custom unicode glyphs are ignored; SVG icons are used instead. */
  @Input() glyph = '';
  @Input() hue = 168;
  @Input() packageType: PackageType | '' = '';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';

  get kind(): PackageType | 'default' {
    return this.packageType || 'default';
  }
}
