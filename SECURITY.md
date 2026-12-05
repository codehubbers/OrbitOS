# Security policy

## Supported versions

OrbitOS ships continuously from `main`, and every merge is deployed to
https://orbitos.codehubbers.com. Only `main` and the live site are supported:
please check that a problem still exists there before reporting it.

## Reporting a vulnerability

**Please don't open a public issue, pull request or Discord message about a
vulnerability.**

Report it privately through GitHub instead:
[**Report a vulnerability**](https://github.com/codehubbers/OrbitOS/security/advisories/new)
(Security tab → "Report a vulnerability"). Only the maintainers can see it.

A good report includes:

- what an attacker can do, and what they need first (an account? a shared
  document? a malicious App Store package?);
- the affected file and line, or the endpoint, on current `main`;
- **steps or a script that reproduce it** on `main` or a local build, such as a
  failing test, a `curl` command or a small proof of concept;
- if you have one, a suggested fix, ideally with a test showing the problem is
  gone.

Reports that can be reproduced get fixed much faster than reports we have to
verify from scratch.

## What happens next

OrbitOS is maintained by volunteers, so these are goals, not guarantees:

- we aim to acknowledge your report within a few days;
- we'll confirm whether we can reproduce it and keep you posted on the fix in
  the private advisory;
- once a fix is merged and deployed, we publish the advisory and credit you,
  unless you'd rather stay anonymous.

## Scope

In scope: the code in this repository and the live site at
https://orbitos.codehubbers.com.

Out of scope:

- denial of service by flooding requests, and anything that degrades the live
  site for other people;
- social engineering of maintainers or users;
- issues in third-party services (Google, GitHub, Cloudflare, Open-Meteo)
  rather than in how OrbitOS uses them;
- reports from automated scanners that don't show a way to actually exploit
  the issue.

## Testing safely

Please test against a local build (see [Setup in the README](README.md#setup))
whenever you can. On the live site, only use accounts you own, never access or
change other people's data, and stop as soon as you've confirmed the issue. We
won't take action against good-faith research that follows these rules.
