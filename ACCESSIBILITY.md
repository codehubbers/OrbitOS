# Accessibility

OrbitOS should be usable by everyone, whether you use a keyboard, a screen
reader, magnification, high contrast or reduced motion. We're not there yet.
This page says honestly where we are, what we're working on, and how to tell
us when something gets in your way.

## Our commitment

- We aim for [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA. OrbitOS
  doesn't meet it everywhere yet (see [Known limitations](#known-limitations)).
- New features should work with the keyboard, have accessible names and use
  theme colours (so every theme, including High Contrast, applies).
  [CONTRIBUTING.md](CONTRIBUTING.md) asks for this in every PR.
- Accessibility bugs are real bugs: we label them
  [`accessibility`](https://github.com/codehubbers/OrbitOS/issues?q=is%3Aopen+label%3Aaccessibility)
  and they're good first issues for anyone who wants to help.

## What works today

- **High Contrast theme**, plus light, dark and four more themes, in
  Settings → Appearance.
- **Language and direction:** the UI is translated (English, German, Spanish,
  Chinese Simplified and Hong Kong), and the page's `lang` and `dir` follow
  the chosen language.
- **Keyboard:**
  - Calculator takes number, operator, Enter, Backspace and Escape keys.
  - Ctrl+Alt+L (Cmd+Ctrl+L on a Mac) locks the screen; unlocking asks for
    your password.
  - Forms (sign in, register, change password) and Settings controls are
    standard, focusable form elements.
- **Screen readers:**
  - Settings uses labelled radio groups and switches.
  - Errors and status messages are announced (`role="alert"` /
    `role="status"`).
  - Many icon-only buttons have labels (not all yet, see #81), and
    decorative images are hidden from screen readers.
- **Lock screen:** while locked, the desktop behind it is inert, so neither
  the keyboard nor a screen reader can reach it.

## Known limitations

These are known gaps. Help with any of them is very welcome.

- **Desktop icons need a mouse:** they open on double-click and can't be
  focused or opened with the keyboard yet.
- **Windows need a mouse to move and resize:** title-bar dragging, resizing
  and snapping have no keyboard equivalent yet.
- **Taskbar and window controls:** some are missing accessible names and
  visible keyboard focus. Tracked in
  [#81](https://github.com/codehubbers/OrbitOS/issues/81).
- **Reduced motion:** `prefers-reduced-motion` is honoured on the Settings
  page, but window open, close and minimise animations still play.
- **Screen readers:** we haven't tested systematically with NVDA, JAWS,
  VoiceOver or TalkBack yet, so expect rough edges, especially in the Notes
  editor and in community apps from the App Store.
- **Community apps:** apps installed from the App Store are made by other
  people and may not meet these standards.
- **Phones and tablets:** OrbitOS is designed for desktop browsers for now;
  responsive layouts are tracked in
  [#99](https://github.com/codehubbers/OrbitOS/issues/99).

## Supported environments

- **Browsers:** current versions of Chrome, Edge, Firefox and Safari on
  desktop.
- **Screen size:** desktop and laptop screens; see the phones and tablets note
  above.
- **Assistive technology:** we want OrbitOS to work with common screen
  readers and with browser and OS zoom, magnification, high-contrast and
  reduced-motion settings. As noted above, this isn't systematically tested
  yet.

## Reporting a barrier

If something in OrbitOS gets in your way, we want to know:

- **GitHub:** [open a bug report](https://github.com/codehubbers/OrbitOS/issues/new/choose)
  and mention "accessibility" in the title. We'll add the label.
- **Discord:** ask in our [server](https://discord.gg/NW2YZACf4k) if you'd
  rather not use GitHub.

It helps to include:

- what you were trying to do, and what got in the way;
- your browser, operating system and any assistive technology (with
  versions, if you know them);
- the page or app, and screenshots or a short recording if you can.

OrbitOS is maintained by volunteers. We aim to reply within a few days and
treat barriers that block a task completely as high priority.
