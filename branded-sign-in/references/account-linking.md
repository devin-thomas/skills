# Account linking

One person, one account, several sign-in methods. Linking decides which method reaches which account, so it is part of the auth contract the screens carry. Build it this way whenever an account can have more than one method (providers such as Google, GitHub and Discord, passkeys, email links).

## Rules

- **An email match is never a merge.** Two methods that report the same email stay separate accounts until the person links them. Turn off implicit linking; a provider sign-in whose email matches an existing account is refused with a message, not attached.
- **Link from a signed-in session.** The account page lists each method and offers "Link GitHub" (and so on) for the rest. Linking runs the provider's flow while the person is already signed in, so the new method joins the account they are looking at. Allow a linked provider to report a different email.
- **The last method stays.** The account page shows every linked method and refuses to remove the only one left: the server refuses it, and the control is disabled with the reason beside it.
- **Email links sign in; they never enroll.** A passwordless email link goes only to the verified address an existing account already has, and the form answers the same way whether or not the address has an account.

## The provider-email pitfall

A provider reports its own idea of the person's email, often not the address they use for the product. GitHub is the usual case: with no public email, it reports the account's primary email (Better Auth reads `/user/emails`), which is often a work, school or old address. With implicit linking off, that sign-in matches no account, and where sign-up is open it silently creates a new, empty one. The person sees their data gone.

Separate signing in from creating an account, so a provider sign-in that would create an account stops and says so: "That GitHub account isn't linked to an account here. Sign in another way, then link GitHub from your account page." Offer creation as its own deliberate step ("Create an account with GitHub"). Show the same guidance beside the provider buttons on sign-in, and keep closed-enrollment products closed.

## Better Auth

```ts
account: {
  accountLinking: {
    enabled: true,
    disableImplicitLinking: true, // same-email provider sign-in → account_not_linked
    allowDifferentEmails: true,   // a linked provider may report another email
    allowUnlinkingAll: false,     // the last method can't be removed
  },
},
socialProviders: {
  github: { clientId, clientSecret, disableImplicitSignUp: true }, // creation needs requestSignUp: true
},
plugins: [magicLink({ disableSignUp: true /* … */ })],
```

The client links with `linkSocial({ provider, callbackURL })` and removes with `unlinkAccount({ accountId })`; `listUserAccounts` feeds the method list. Map the `account_not_linked` error to the "sign in another way, then link" message, and give a closed product a user-create hook that refuses anyone outside its enrollment rule. On a managed Better Auth service, check which of these settings it exposes; for Neon Auth see below.

### Neon Auth

Checked 2026-12-07 on Better Auth 1.7.29 under Neon Auth: it cannot enforce the rules above, so prefer a self-run Better Auth (like Uppercut Account) whenever they matter.

- `linkSocial` from a signed-in session fails with `state_mismatch`: it sets its state cookie on the app's domain and Neon's callback runs on Neon's host. Sign-in works because it goes through Neon's `/sign-in/social/init` hop.
- `allowDifferentEmails`, `trustedProviders` and `disableImplicitLinking` cannot be set (the auth config update takes only `name`). Neon links by verified email alone, and ties a provider account to a new user before the app sees the sign-in, so the app can warn but not refuse. `/delete-user` returns 404.
- What works: list linked methods with `/list-accounts`; say on the sign-in page which email each provider uses; on a brand-new empty account, warn with Sign out / Keep. For a provider with a different email, the person makes the product's email primary there first (GitHub: add, confirm, set primary), then signs in with it.

Reference implementation: Uppercut Account (`uppercut-labs/uppercut-account`, private), in `src/account/auth.ts` (config), `src/account/browser.ts` (link, unlink and sign-in actions), `src/account/app.ts` (method list and error messages) and `tests/account-ui.test.ts`.

## Checklist

- [ ] Implicit linking is off, and a same-email provider sign-in gets the "sign in another way, then link" message.
- [ ] A provider sign-in that would create an account stops with that message unless the person chose to create one.
- [ ] The signed-in account page lists every linked method and links each configured one that isn't.
- [ ] Removing the last method is refused by the server and disabled in the UI with its reason.
- [ ] Email links reach existing verified accounts only and never create one.
- [ ] A test covers each line above: refused implicit link, refused implicit sign-up, link from session, method list, last-method refusal, email link without enrollment.
