import { ApiKeyScope, DeprecationReason, PackageKind, PackageSort, ReportReason } from '../core/api/models';

export const KIND_LABELS: Readonly<Record<PackageKind, string>> = {
  'source-library': $localize`Source library`,
  library: $localize`Native library`,
  application: $localize`Application`,
};

export const SORT_LABELS: Readonly<Record<PackageSort, string>> = {
  relevance: $localize`Relevance`,
  downloads: $localize`Downloads`,
  updated: $localize`Recently updated`,
  created: $localize`Newest`,
};

const TARGET_LABELS: Readonly<Record<string, string>> = {
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
  wasm: 'WebAssembly',
  android: 'Android',
  ios: 'iOS',
  'native-aot': 'Native AOT',
};

export function targetLabel(target: string): string {
  return TARGET_LABELS[target] ?? target;
}

export const DEPRECATION_LABELS: Readonly<Record<DeprecationReason, string>> = {
  legacy: $localize`It is no longer maintained`,
  'critical-bugs': $localize`It has critical bugs`,
  other: $localize`Another reason`,
};

export const REPORT_LABELS: Readonly<Record<ReportReason, string>> = {
  malware: $localize`It contains malware or steals data`,
  vulnerability: $localize`It has a security vulnerability`,
  copyright: $localize`It infringes a copyright or a license`,
  impersonation: $localize`It pretends to be another package or publisher`,
  other: $localize`Something else`,
};

export const SCOPE_LABELS: Readonly<Record<ApiKeyScope, string>> = {
  'push-new': $localize`Publish new packages`,
  'push-version': $localize`Publish new versions of my packages`,
  unlist: $localize`List and unlist versions`,
};
