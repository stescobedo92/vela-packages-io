import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PackageOwner } from '../../core/models/package.model';
import { PackageService } from '../../core/services/package.service';
import { PackageCard } from '../../shared/components/package-card/package-card';
import { CompactNumberPipe } from '../../shared/pipes/format-number.pipe';

@Component({
  selector: 'app-profile',
  imports: [RouterLink, PackageCard, CompactNumberPipe],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly packages = inject(PackageService);

  protected readonly owner = signal<PackageOwner | undefined>(undefined);
  protected readonly ownedPackages = computed(() => {
    const o = this.owner();
    return o ? this.packages.getPackagesByOwner(o.id) : [];
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const handle = params.get('handle') ?? '';
      this.owner.set(this.packages.getOwner(handle));
    });
  }
}
