import type { CatalogBundle, CatalogSnapshot, PointerEntry, RetiredSkill } from './types.js';

const ID_PATTERN = /^[a-z][a-z0-9-]*$/;
const VERSION_PATTERN = /^[1-9][0-9]*\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const INSTALL_KINDS = ['pypi', 'npm', 'app-download', 'plugin-marketplace', 'repository'];

/** A retired catalog id with the pointer entry that stands for it, ready to print. */
export interface RetiredNotice {
  readonly id: string;
  readonly retiredIn: string;
  readonly pointer: PointerEntry;
  /** The pointer's first `install[].text`. */
  readonly install: string;
  /** `https://starter.uppercut-labs.com/skills/<id>`. */
  readonly url: string;
}

export interface RetiredCatalog {
  /** Retired ids that are no longer in the catalog, by id. */
  readonly retired: ReadonlyMap<string, RetiredNotice>;
  /** Every pointer entry the bundle carries, in the bundle's order. */
  readonly pointers: readonly PointerEntry[];
}

/**
 * Reads the retired ids and pointer entries a bundle carries. A bundle with neither retires nothing.
 * An id the catalog still lists is not retired, whatever `retired` says: the catalog wins.
 */
export function readRetiredCatalog(bundle: CatalogBundle, snapshot: CatalogSnapshot): RetiredCatalog {
  const pointers = bundle.pointers ?? [];
  const retired = bundle.retired ?? [];
  if (!Array.isArray(pointers) || !Array.isArray(retired)) throw new Error('Bundled retired-skill data is invalid');
  const pointerById = new Map<string, PointerEntry>();
  for (const pointer of pointers) {
    assertPointer(pointer);
    if (pointerById.has(pointer.id)) throw new Error(`Duplicate pointer entry: ${pointer.id}`);
    pointerById.set(pointer.id, pointer);
  }
  const inCatalog = new Set(snapshot.skills.map((entry) => entry.id));
  const notices = new Map<string, RetiredNotice>();
  for (const entry of retired) {
    assertRetired(entry);
    if (notices.has(entry.id)) throw new Error(`Duplicate retired skill: ${entry.id}`);
    const pointer = pointerById.get(entry.pointer);
    if (!pointer) throw new Error(`Retired skill ${entry.id} names a missing pointer entry: ${entry.pointer}`);
    if (inCatalog.has(entry.id)) continue;
    notices.set(entry.id, {
      id: entry.id,
      retiredIn: entry.retiredIn,
      pointer,
      install: pointer.install[0]!.text,
      url: retiredSkillUrl(entry.id),
    });
  }
  return { retired: notices, pointers: structuredClone(pointers) };
}

export function retiredSkillUrl(id: string): string {
  return `https://starter.uppercut-labs.com/skills/${id}`;
}

/** The line `add` prints for a retired id and `show` prints for it. */
export function retiredLine(notice: RetiredNotice): string {
  return `${notice.id} left the Uppercut Labs skills catalog in ${notice.retiredIn}. It ships with ${notice.pointer.title}: ${notice.install}. Details: ${notice.url}`;
}

/** What `show` returns for a retired id, in the CLI and in the loopback MCP server, and what `add` lists in its JSON error. */
export function retiredRecord(notice: RetiredNotice) {
  return {
    kind: 'retired', id: notice.id, retiredIn: notice.retiredIn, title: notice.pointer.title, summary: notice.pointer.summary,
    pointer: notice.pointer.id, homepage: notice.pointer.homepage, install: notice.pointer.install, url: notice.url,
    message: retiredLine(notice),
  };
}

/** The message of the `retired-skill` error: one line per retired id, then the closing line. */
export function retiredAddMessage(notices: readonly RetiredNotice[]): string {
  return [...notices.map(retiredLine), 'Nothing was installed.'].join('\n');
}

export function retiredRemovedLine(notice: RetiredNotice): string {
  return `Removed ${notice.id}: it left the catalog in ${notice.retiredIn} and ships with ${notice.pointer.title}. To keep using it: ${notice.install}. Details: ${notice.url}`;
}

export function retiredKeptLine(notice: RetiredNotice): string {
  return `Kept ${notice.id} because its files were changed locally; it is no longer updated. It left the catalog in ${notice.retiredIn} and ships with ${notice.pointer.title}: ${notice.install}. Details: ${notice.url}`;
}

export function retiredDoctorLine(notice: RetiredNotice): string {
  return `Retired skill installed: ${notice.id} (ships with ${notice.pointer.title}; run update to remove the unchanged copy)`;
}

export function pointerListLine(pointer: PointerEntry): string {
  return `${pointer.id}  ${pointer.title}  ${pointer.install[0]!.text}`;
}

function assertRetired(entry: RetiredSkill): void {
  if (typeof entry !== 'object' || entry === null || typeof entry.id !== 'string' || !ID_PATTERN.test(entry.id)
    || typeof entry.retiredIn !== 'string' || !VERSION_PATTERN.test(entry.retiredIn)
    || typeof entry.pointer !== 'string' || !ID_PATTERN.test(entry.pointer)) {
    throw new Error('Bundled retired-skill entry is invalid');
  }
}

function assertPointer(pointer: PointerEntry): void {
  const id = typeof pointer === 'object' && pointer !== null ? String(pointer.id) : String(pointer);
  if (typeof pointer !== 'object' || pointer === null || typeof pointer.id !== 'string' || !ID_PATTERN.test(pointer.id)
    || typeof pointer.title !== 'string' || !pointer.title.trim() || typeof pointer.summary !== 'string'
    || !Array.isArray(pointer.install) || pointer.install.length === 0 || !Array.isArray(pointer.skills) || !Array.isArray(pointer.replaces)) {
    throw new Error(`Bundled pointer entry is invalid: ${id}`);
  }
  for (const install of pointer.install) {
    if (typeof install !== 'object' || install === null || !INSTALL_KINDS.includes(install.kind)
      || typeof install.text !== 'string' || !install.text.trim() || typeof install.url !== 'string') {
      throw new Error(`Bundled pointer entry has an invalid install step: ${id}`);
    }
  }
}
