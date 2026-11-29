# Authorization screens

An authorization screen is any surface where the user lets an app or agent act on their account: OAuth or OpenID Connect consent, MCP connector authorization, "Allow X to use Y", device authorization (a code shown on another screen), and linking an account from another app. A sign-in page reached in the middle of such a request is one too, because the request is still pending.

Two brands share the screen: the requesting client and the product being reached. The user decides from what they see, so each must be recognizable and neither may borrow the other's identity.

## What the screen shows

- **The requesting client**, by its official name and official artwork (see below). An unrecognized client gets the neutral treatment instead.
- **The product being reached**, with its own approved name and mark, at least as prominent as the client. Several brands' rules forbid showing their marks above yours, and the user is granting access to your product, not theirs.
- **The signed-in account**: the email or display name the grant will belong to, with a way to use a different account when the authorization server supports it.
- **The access in plain words**: what the client will be able to do, on which product or resource, and for how long ("Stays connected until you remove it"). Translate scopes into sentences; raw scope strings are secondary detail at most.
- **Allow and Deny**, both visible, both reachable by keyboard, with Deny never hidden behind a menu. Say where the user can remove the access later.

On a sign-in page that is holding a pending request, name and show the client the same way ("Sign in to continue to Claude"), so the user knows who is asking before they authenticate. Device authorization shows the code to compare beside the client's identity. A list of connected apps or agents carries the same artwork for each client, so the user can recognize what to remove.

The heading names the action in plain words, such as "Allow Claude to use Acme Notes?". The copy rules of the product apply here as everywhere else.

## Identifying the client

Decide who the client is from a trusted record: a reviewed registry keyed by the exact client ID (a registered client ID, or a client ID metadata document URL matched exactly), not from the display name the request carries. A `client_name` or `logo_uri` sent by a dynamically registered or metadata-document client is a claim. Show it only after the authorization server has accepted that client (an allowlist or a verified domain), and show the domain it was published from beside it.

- **Known client**: its official artwork, vendored into the repository.
- **Unknown or unverified client**: a neutral glyph or monogram that resembles no brand, the stated name marked as unverified, and the publishing domain. A name that matches a brand never earns that brand's logo.

## Where the artwork comes from

Use these sources in order, and record which one each asset came from:

1. **The client's official brand assets**: its brand page, press kit or media kit. Pick the variant made for your background (light artwork on dark surfaces, dark on light) and the form that fits the slot: a symbol or app icon beside the visible name, or an official lockup that already contains the name. When the artwork contains the name, the name is its alt text rather than repeated beside it.
2. **The client's `logo_uri`** from its OAuth client metadata (RFC 7591 registration or its client ID metadata document). It is the client's own declaration, useful as a cross-check or when no brand kit exists. Review it, then vendor it like any other asset.
3. **Nothing approved**: use the neutral treatment and record the missing artwork.

Vendor each file unchanged into the repository and serve it from your own origin or embed it; a hotlinked logo breaks under a strict content security policy, leaks the user's visit to the client's host, and can change without review. Record each asset's source URL, file name, retrieval date and the brand's usage rules in the consuming project's asset record.

Follow each brand's published rules. They commonly require the artwork unaltered (no recoloring, reshaping, effects or CSS filters that fake a variant), clear space and a readable background, and no suggestion of endorsement or partnership. Some forbid pairing their symbol with a wordmark or composing your own lockup, so place your product's mark separately instead of building a combined logo. Section 2 of the skill (logo geometry) applies to every client mark at every size used.

## Checks

- Render desktop and narrow phone, in light and dark (or state that the product ships one theme), for each known client, the unknown-client fallback, and the deny, expired and error states.
- Each logo image has an accessible name: alt text with the brand name when the name is not visible next to it, or empty alt when visible text already names it, so screen readers announce it once. Allow and Deny have accurate names, and the summary sentence is reachable before them.
- Every client mark passes the computed geometry check from section 2, including clipping ancestors.
- Dark mode shows the variant the brand made for it.
- Rendering makes no request to a client's host for artwork; check the content security policy and the network log.

Complete when every authorization surface in scope shows the requesting client, the product, the account and the access as above, with sources and usage rules recorded and the checks run.
