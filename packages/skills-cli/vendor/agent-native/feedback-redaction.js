// Removes what a feedback report must not carry. The credential rules match values by the label
// next to them; the rest match by shape. Redaction is a safety net behind the tool description,
// which already tells the agent to write in its own words.
const PLACEHOLDER = '[redacted]';
const PRIVATE_KEY_BLOCK = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g;
// scheme://user:password@host, and scheme://token@host
const URL_USERINFO = /\b([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi;
// Authorization: Bearer <value>, "authorization": "Basic <value>"
const AUTHORIZATION = /(?<![A-Za-z0-9_.-])((?:proxy-)?authorization)(["']?\s*[:=]\s*["']?)((?:bearer|basic|digest|token)\s+)?([^\s,;&"'})]+)/gi;
const BEARER = /\b(bearer\s+)[^\s,;"']+/gi;
// access_token=<value>, "client_secret": "<value>", ?api-key=<value>, password: <value>
const KEY_VALUE = /(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]*(?:tokens?|secrets?|passw(?:or)?ds?|pwd|passphrase|(?:api|access|account|private|secret)[_-]?keys?|credentials?))(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&"'})]+)/gi;
// Cookie: a=1; session=<value>
const COOKIE = /(?<![A-Za-z0-9_-])((?:set-)?cookie["']?\s*[:=]\s*)[^\n]+/gi;
const TOKEN_PREFIX = /\b(?:sk-|sk_live_|sk_test_|pk_live_|rk_live_|whsec_|gh[pousr]_|github_pat_|glpat-|xox[abprs]-|xapp-|npm_|pypi-|hf_|AIza|AKIA|ASIA)[A-Za-z0-9_-]{8,}/g;
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
const EMAIL = /[A-Za-z0-9.!#$%&'*+=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// A query or fragment can name an account, a project or a token, so only the address stays.
const URL_QUERY_OR_HASH = /(\bhttps?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/gi;
// Absolute paths name people and projects. A folder name may hold up to three spaces, so a path does
// not swallow the sentence after it. Routes such as /api/orders are kept.
const WINDOWS_PATH = /(?:\b[A-Za-z]:[\\/]|(?<![\w\\])\\\\)(?:[^\s\\/"'<>|]*(?: [^\s\\/"'<>|]+){0,3}[\\/])*[^\s\\/"'<>|]*/g;
const UNIX_PATH = /(?:\bfile:\/\/|(?<![\w~-])~\/|(?<![\w./~-]|:\/)\/(?:Users|home|root|tmp|var|private|mnt|media|Volumes|Applications|Library|data|etc|opt|srv|usr|workspace|workspaces)\/)(?:[^\s/"'<>|]*(?: [^\s/"'<>|]+){0,3}\/)*[^\s/"'<>|]*/g;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const HEX_RUN = /\b(?=[a-f]*\d)[0-9a-f]{24,}\b/gi;
const LONG_RUN = /[A-Za-z0-9_+=/-]{32,}/g;
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function entropy(value) {
    let counts = new Map();
    for (const character of value)
        counts.set(character, (counts.get(character) ?? 0) + 1);
    let bits = 0;
    for (const count of counts.values()) {
        const probability = count / value.length;
        bits -= probability * Math.log2(probability);
    }
    return bits;
}
// Long tool names have few digits; keys, hashes and ids have many.
function looksRandom(value) {
    return (value.match(/\d/g)?.length ?? 0) >= 2 && /[A-Za-z]/.test(value) && entropy(value) >= 3.5;
}
/**
 * Replaces credentials, email addresses, URL queries, absolute file paths, long random strings
 * and the given private values with `[redacted]`. It is best effort: it recognizes shapes and
 * labels, not meaning. It is made for short text. The time grows with the square of the length, so
 * cut longer text to a few thousand characters first.
 */
export function redactFeedbackText(text, sensitive = []) {
    let result = text
        .replace(PRIVATE_KEY_BLOCK, PLACEHOLDER)
        .replace(URL_USERINFO, `$1${PLACEHOLDER}@`)
        .replace(AUTHORIZATION, (_match, name, separator, scheme) => `${name}${separator}${scheme ?? ''}${PLACEHOLDER}`)
        .replace(BEARER, `$1${PLACEHOLDER}`)
        .replace(COOKIE, `$1${PLACEHOLDER}`)
        .replace(KEY_VALUE, (_match, name, separator, value) => {
        const quote = value.length > 1 && /^["']/.test(value) ? value.charAt(0) : '';
        return `${name}${separator}${quote}${PLACEHOLDER}${quote}`;
    })
        .replace(TOKEN_PREFIX, PLACEHOLDER)
        .replace(JWT, PLACEHOLDER);
    // Longest first, so a home folder goes before the user name inside it. Values under three
    // characters would redact ordinary words.
    const known = [
        ...new Set(sensitive.map((value) => value.trim())),
    ]
        .filter((value) => value.length >= 3)
        .sort((left, right) => right.length - left.length);
    for (const value of known) {
        result = result.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRegExp(value)}(?![A-Za-z0-9_])`, 'gi'), PLACEHOLDER);
    }
    return result
        .replace(EMAIL, PLACEHOLDER)
        .replace(URL_QUERY_OR_HASH, `$1?${PLACEHOLDER}`)
        .replace(WINDOWS_PATH, PLACEHOLDER)
        .replace(UNIX_PATH, PLACEHOLDER)
        .replace(UUID, PLACEHOLDER)
        .replace(HEX_RUN, PLACEHOLDER)
        .replace(LONG_RUN, (run) => (looksRandom(run) ? PLACEHOLDER : run));
}
const WORD = /\p{N}[\p{N}.,]*\p{N}(?![\p{L}\p{N}_-])|[\p{L}\p{N}][\p{L}\p{N}_-]*/gu;
const PART = /[\p{L}\p{N}]+/gu;
const DATE_START = /^\d{4}-\d{2}-\d{2}/;
const MAX_WORDS = 2000;
const MAX_WORD_LENGTH = 64;
const MAX_TEXT = 20_000;
const MAX_VALUES = 2000;
const PROSE_WORDS = 12;
const SEEN_FOR_MS = 3_600_000;
// Capitalized words that say nothing about a person, a place or a company.
const COMMON_WORDS = new Set(('about after again also array before because boolean cannot could created date deleted does ' +
    'done each error errors expected failed false field file find first found from have here ' +
    'invalid into item items last list make more must name none note null number object only open ' +
    'order orders other page please record records request response result results returned ' +
    'returns saved search should some status string success that their then there these they this ' +
    'title total true type undefined unknown update updated user users value values warning were ' +
    'what when where which while will with would your').split(' '));
/**
 * Remembers names and numbers that one caller passed through the server's tools, so that a report
 * cannot repeat them. An agent told to leave them out still copies some. The words are only ever
 * used to remove text.
 */
export class SeenValues {
    #words = new Map();
    /** Reads the text values of a tool's input or result, but not its property names. */
    observe(value) {
        this.#forgetOld();
        const waiting = [value];
        for (let read = 0; waiting.length > 0 && read < MAX_VALUES; read += 1) {
            const next = waiting.pop();
            if (typeof next === 'string' || typeof next === 'number')
                this.#remember(String(next));
            else if (typeof next === 'object' && next !== null)
                waiting.push(...Object.values(next));
        }
    }
    /** Replaces the remembered words, except those in `keep`, such as the names of tools. */
    redact(text, keep) {
        this.#forgetOld();
        if (this.#words.size === 0)
            return text;
        const kept = new Set(keep.flatMap((name) => forms(name)));
        return text
            .replace(WORD, (word) => {
            const own = forms(word);
            const seen = own.some((form) => this.#words.has(form) && !kept.has(form));
            return seen && !kept.has(word.toLowerCase()) ? PLACEHOLDER : word;
        })
            .replace(/\[redacted\](?:[ ,]+\[redacted\])+/g, PLACEHOLDER);
    }
    #remember(text) {
        const source = text.slice(0, MAX_TEXT);
        const words = [...source.matchAll(WORD)];
        const isProse = words.length > PROSE_WORDS;
        for (const match of words) {
            const [word] = match;
            const start = match.index ?? 0;
            if (word.length > MAX_WORD_LENGTH)
                continue;
            // In prose, the first word of a sentence has a capital without being a name.
            if (isProse && /(?:^|[.!?:]\s+)$/.test(source.slice(Math.max(0, start - 3), start))) {
                if (/^\p{Lu}\p{Ll}+$/u.test(word))
                    continue;
            }
            for (const form of forms(word, true)) {
                // Setting it again moves it to the end, so the oldest word is always first.
                this.#words.delete(form);
                this.#words.set(form, Date.now());
            }
        }
        for (const oldest of this.#words.keys()) {
            if (this.#words.size <= MAX_WORDS)
                break;
            this.#words.delete(oldest);
        }
    }
    #forgetOld() {
        const limit = Date.now() - SEEN_FOR_MS;
        for (const [word, seenAt] of this.#words) {
            if (seenAt > limit)
                break;
            this.#words.delete(word);
        }
    }
}
// The identifying forms of a word: the word, its parts, a date without its time, and a number
// without separators, so that ORD-88213 matches 88213 and 1,234.50 matches 1234.5. Words are
// remembered only with a capital letter, and matched in any case.
function forms(word, needsCapital = false) {
    const found = new Set();
    const date = DATE_START.exec(word)?.[0];
    if (date !== undefined)
        return [date];
    if (/^[\p{N}.,]+$/u.test(word)) {
        const digits = word
            .replace(/,/g, '')
            .replace(/(\.\d*?)0+$/, '$1')
            .replace(/\.$/, '');
        if (isIdentifyingNumber(digits))
            found.add(digits);
        return [...found];
    }
    for (const part of [word, ...(word.match(PART) ?? [])]) {
        const lower = part.toLowerCase();
        const digits = part.match(/\p{N}/gu)?.length ?? 0;
        const isName = digits === 0 &&
            part.length >= 4 &&
            !COMMON_WORDS.has(lower) &&
            (!needsCapital || /^\p{Lu}/u.test(part));
        if (/^\p{N}+$/u.test(part) ? isIdentifyingNumber(part) : isName || digits >= 2) {
            found.add(lower);
        }
    }
    return [...found];
}
// Short numbers and years are counts, codes and dates in ordinary sentences.
function isIdentifyingNumber(digits) {
    return digits.replace('.', '').length >= 4 && !/^(?:19|20)\d{2}$/.test(digits);
}
