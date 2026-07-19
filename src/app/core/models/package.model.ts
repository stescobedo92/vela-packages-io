export type PackageType = 'library' | 'tool' | 'adapter' | 'template' | 'symbol';

export type TargetPlatform =
  | 'native-aot'
  | 'windows'
  | 'linux'
  | 'macos'
  | 'wasm';

export interface PackageOwner {
  id: string;
  displayName: string;
  handle: string;
  avatarHue: number;
  bio: string;
  website?: string;
  packagesCount: number;
  totalDownloads: number;
}

export interface PackageVersion {
  version: string;
  publishedAt: string;
  downloads: number;
  prerelease: boolean;
  listed: boolean;
  releaseNotes?: string;
}

export interface PackageDependency {
  id: string;
  versionRange: string;
}

export interface VelaPackage {
  id: string;
  title: string;
  description: string;
  summary: string;
  /** Custom glyph; when empty/omitted the default package icon is shown. */
  iconGlyph?: string;
  iconHue: number;
  authors: string[];
  owners: string[];
  tags: string[];
  license: string;
  projectUrl?: string;
  repositoryUrl?: string;
  packageType: PackageType;
  targets: TargetPlatform[];
  totalDownloads: number;
  listed: boolean;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
  versions: PackageVersion[];
  dependencies: PackageDependency[];
  readme: string;
}

export type PackageSort = 'relevance' | 'downloads' | 'updated';

export interface PackageSearchFilters {
  query: string;
  packageType: PackageType | 'all';
  targets: TargetPlatform[];
  includePrerelease: boolean;
  sort: PackageSort;
}

export interface GalleryStats {
  packages: number;
  downloads: number;
  authors: number;
  versions: number;
  lastDayDownloads: number;
}
