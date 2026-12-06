export type SourceChannel = 'bundled' | 'github';

export interface SkillPrerequisite {
  skillId?: string;
  platform?: string;
  application?: string;
  reason?: string;
}

export interface CatalogEntry {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: 'plan' | 'build' | 'specialized' | 'fun';
  order: number;
  sourceRepo: string;
  sourcePath: string;
  sourceVersion?: string | null;
  sourceRevision: string;
  sourceRef?: string;
  public: boolean;
  ownedBy: string;
  relatedSkills: string[];
  prerequisites: SkillPrerequisite[];
  recommendationOnly: boolean;
}

export interface CatalogSnapshot {
  $schema?: string;
  version: string;
  categories: string[];
  skills: CatalogEntry[];
}

export interface BundledFile {
  path: string;
  contentBase64: string;
  sha256: string;
  executable?: boolean;
}

export interface BundledSkill {
  sourceRevision: string;
  license?: string;
  attribution?: string;
  files: BundledFile[];
}

/** A catalog id that left the catalog; `pointer` names the pointer entry that stands for it. */
export interface RetiredSkill {
  id: string;
  retiredIn: string;
  pointer: string;
}

export type PointerInstallKind = 'pypi' | 'npm' | 'app-download' | 'plugin-marketplace' | 'repository';

export interface PointerInstall {
  kind: PointerInstallKind;
  text: string;
  url: string;
}

export interface PointerSkill {
  id: string;
  repository: string;
  path: string;
  dvnSelector: string | null;
  hostedUrl: string | null;
}

/** One `pointers/<id>.json` file: a product that ships skills the catalog does not carry. */
export interface PointerEntry {
  id: string;
  title: string;
  summary: string;
  homepage: string;
  skills: PointerSkill[];
  install: PointerInstall[];
  replaces: string[];
}

/**
 * What the installer reads from `packages/skills-cli/src/generated/bundle.ts`.
 *
 * `retired` and `pointers` are the retired ids of `manifest/catalog.json` and the contents of every
 * `pointers/*.json` file, copied unchanged and in file order. A bundle without them retires nothing.
 */
export interface CatalogBundle {
  schemaVersion: '1.0.0';
  manifest: CatalogSnapshot;
  skills: Record<string, BundledSkill>;
  resolvedSourceRevisions?: Record<string, string>;
  retired?: RetiredSkill[];
  pointers?: PointerEntry[];
}

export interface MaterializedFile {
  path: string;
  bytes: Uint8Array;
  sha256: string;
  executable: boolean;
}

export interface MaterializedSkill {
  entry: CatalogEntry;
  sourceRevision: string;
  license?: string;
  attribution?: string;
  files: MaterializedFile[];
}

export interface CatalogPolicy {
  approvedRepositories?: ReadonlySet<string>;
  approvedPrefixes?: Readonly<Record<string, readonly string[]>>;
}
