/** Types of the registry's HTTP API. A `null` number or date means "not known", never zero. */

export type PackageKind = 'application' | 'library' | 'source-library';
export type PackageSort = 'relevance' | 'downloads' | 'updated' | 'created';
export type DeprecationReason = 'legacy' | 'critical-bugs' | 'other';
export type ApiKeyScope = 'push-new' | 'push-version' | 'unlist';
export type ReportReason = 'malware' | 'vulnerability' | 'copyright' | 'impersonation' | 'other';

export interface Page<T> {
  readonly total: number;
  readonly items: readonly T[];
}

export interface Site {
  readonly name: string;
  readonly publicUrl: string;
  readonly sourceUrl: string;
  readonly tufRootFingerprint: string | null;
  readonly registration: 'open' | 'closed';
  readonly maxPackageBytes: number;
}

export interface GalleryStats {
  readonly packages: number;
  readonly versions: number;
  readonly owners: number;
  readonly downloads: number;
  readonly downloadsLast24Hours: number;
  readonly downloadsLast30Days: number;
}

export interface PackageSummary {
  readonly id: string;
  readonly version: string;
  readonly title: string | null;
  readonly summary: string | null;
  readonly authors: readonly string[];
  readonly owners: readonly string[];
  readonly tags: readonly string[];
  readonly license: string | null;
  readonly kind: PackageKind;
  readonly targets: readonly string[];
  readonly totalDownloads: number | null;
  readonly verified: boolean;
  readonly prerelease: boolean;
  readonly deprecated: boolean;
  readonly hasIcon: boolean;
  readonly createdAt: string | null;
  readonly updatedAt: string | null;
  readonly listed?: boolean;
}

export interface PackageVersionItem {
  readonly version: string;
  readonly publishedAt: string | null;
  readonly downloads: number | null;
  readonly prerelease: boolean;
  readonly listed: boolean;
  readonly deprecated: boolean;
  readonly size: number | null;
}

export interface PackageDependency {
  readonly id: string;
  readonly range: string;
}

export interface Deprecation {
  readonly reason: DeprecationReason;
  readonly message: string | null;
  readonly alternateId: string | null;
}

export interface PackageVersion {
  readonly id: string;
  readonly version: string;
  readonly title: string | null;
  readonly summary: string | null;
  readonly description: string | null;
  readonly authors: readonly string[];
  readonly owners: readonly string[];
  readonly tags: readonly string[];
  readonly license: string | null;
  readonly kind: PackageKind;
  readonly targets: readonly string[];
  readonly projectUrl: string | null;
  readonly repositoryUrl: string | null;
  readonly releaseNotes: string | null;
  readonly readme: string | null;
  readonly dependencies: readonly PackageDependency[];
  readonly publishedAt: string | null;
  readonly publishedBy: string | null;
  readonly downloads: number | null;
  readonly size: number | null;
  readonly sha256: string | null;
  readonly listed: boolean;
  readonly prerelease: boolean;
  readonly hasIcon: boolean;
  readonly deprecation: Deprecation | null;
  readonly downloadUrl: string | null;
}

export interface PackageDetail extends PackageSummary {
  readonly listed: boolean;
  readonly versions: readonly PackageVersionItem[];
  readonly latest: PackageVersion;
}

export interface DailyDownloads {
  /** `YYYY-MM-DD`, UTC. */
  readonly date: string;
  readonly downloads: number;
}

export interface DownloadHistory {
  readonly daily: readonly DailyDownloads[];
  readonly versions: readonly { readonly version: string; readonly downloads: number }[];
}

export interface OwnerProfile {
  readonly handle: string;
  readonly displayName: string | null;
  readonly bio: string | null;
  readonly website: string | null;
  readonly createdAt: string | null;
  readonly packages: number;
  readonly downloads: number;
}

export interface PackageQuery {
  readonly q?: string;
  readonly kind?: PackageKind | '';
  readonly target?: string;
  readonly prerelease?: boolean;
  readonly sort?: PackageSort;
  readonly skip?: number;
  readonly take?: number;
}

export interface Me {
  readonly handle: string;
  readonly displayName: string | null;
  readonly email: string;
  readonly bio: string | null;
  readonly website: string | null;
  readonly isAdmin: boolean;
  readonly twoFactorEnabled: boolean;
}

export interface ApiKey {
  readonly id: string;
  readonly name: string;
  readonly scopes: readonly ApiKeyScope[];
  readonly pattern: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly lastUsedAt: string | null;
}

export interface CreatedApiKey extends ApiKey {
  readonly secret: string;
}

export interface NewApiKey {
  readonly name: string;
  readonly scopes: readonly ApiKeyScope[];
  readonly pattern: string;
  readonly expiresInDays: number;
  /** Needed when the person signed in some minutes ago; the registry then answers `password_required`. */
  readonly password?: string;
}

/** One browser where somebody signed in to the account. */
export interface AccountSession {
  readonly id: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  /** Whether it is the one that asks. */
  readonly current: boolean;
}

export interface TwoFactorSetup {
  readonly secret: string;
  readonly otpauthUri: string;
}

export interface Invitation {
  readonly packageId: string;
  readonly invitedBy: string;
  readonly createdAt: string;
}

/** An invitation as the owners of the package see it. */
export interface PendingInvitation {
  readonly handle: string;
  readonly invitedBy: string;
  readonly createdAt: string;
}

export interface PackageOwner {
  readonly handle: string;
  readonly displayName: string | null;
}

export interface PushResult {
  readonly id: string;
  readonly version: string;
  readonly url: string;
}

export interface ReservedPrefix {
  readonly prefix: string;
  readonly owner: string;
}

export interface PackageReport {
  readonly id: string | number;
  readonly packageId: string;
  readonly reason: string;
  readonly message: string;
  readonly reportedBy: string | null;
  readonly createdAt: string;
}
