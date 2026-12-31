# Template Mode Guide

## Overview

Template Mode provides a **configuration-driven** architecture that loads site-specific behavior from JSON profiles at runtime. A single `Template.ets` page serves any website by reading its profile — no code changes required to support a new site.

This contrasts with the hardcoded approach in `IndexOriginal.ets`, where all site logic (translation, purify, gestures, navigation) is baked into a single ~1600-line file.

---

## Architecture

```
Index.ets (App Hub)
  ├── IndexOriginal.ets    ← hardcoded, murmansk.travel only
  └── Template.ets          ← config-driven, any site via router params
        ├── ConfigLoader      loads & merges JSON profiles
        ├── WebContainer      WebView + script injection
        ├── Toolbar           top bar (home / refresh / translate)
        ├── TranslateScript   generates translation JS
        └── PurifyScript      generates purify JS
```

### Page Flow

1. `Index.ets` opens `Template.ets` via `router.pushUrl({ url: 'pages/Template', params: { url: 'https://example.com/' } })`
2. `Template.ets` reads the `url` param from `router.getParams()`
3. `ConfigLoader` extracts the domain from the URL
4. Loads and merges: `default.json` → `domains/{domain}.json` → `subdomains/{subdomain}.json`
5. Merged profile drives all modules (toolbar title, translation settings, purify rules, etc.)
6. `WebContainer.onPageEnd` injects scripts into the WebView

---

## Adding a New Site

To add support for a new website:

### Step 1: Create a domain config

Create `entry/src/main/resources/rawfile/profiles/domains/{domain}.json`:

```json
{
  "siteName": "Example Site",
  "siteRoot": "https://example.com",
  "homeLink": {
    "ru": "https://example.com/ru/"
  },
  "toolbar": {
    "title": "Example"
  },
  "purify": {
    "hideSelectors": [],
    "hideTextKeywords": []
  }
}
```

Only override what differs from `default.json`. See the full config reference below.

### Step 2: Add an entry card in Index.ets

Add an `AppCardParams` instance and include it in the build column:

```typescript
private exampleCard: AppCardParams = {
  title: 'Example Site',
  subtitle: '配置驱动版本',
  desc: 'Example description.',
  tag: 'DEV',
  tagColor: '#faad14',
  iconColor: '#3b82f6',
  onTap: () => {
    router.pushUrl({ url: 'pages/Template', params: { url: 'https://example.com/' } })
  }
}
```

No other code changes needed.

---

## Profile Configuration Reference

### Inheritance

```
hardcoded default (ConfigLoader.getHardcodedDefault)
  └── default.json (rawfile/profiles/)
        └── domains/{domain}.json
              └── subdomains/{subdomain}.json
```

Each layer **overrides** the previous. Arrays use different merge strategies per field (see Merge Rules below).

### Merge Rules

| Field | Merge Strategy |
|-------|---------------|
| Scalar fields (`siteName`, `siteRoot`, `enableTranslation`, etc.) | Source overrides target if truthy/non-undefined |
| `homeLink` | Source replaces target entirely |
| `toolbar` | Field-by-field override (source wins if truthy) |
| `translation.ignoreClasses`, `ignoreTags`, `cdnUrls` | Source replaces target if non-empty |
| `purify.hideSelectors`, `hideTextKeywords` | **Concat**: `target.concat(source)` — domain selectors **append** to defaults |
| `purify.urlNormalizationRules` | Source replaces target if non-empty |
| `menu` | Source replaces target if non-empty |

The concat strategy for purify selectors means: put **generic** selectors in `default.json` (social media links, sharing components, footer), and only add **site-specific** selectors in the domain config.

For popup, cookie, consent, app-install, cashback, and ad-like content, prefer the safest available rule:

1. Use exact site-specific selectors only when a screenshot proves they do not match normal homepage modules.
2. Prefer `hideTextKeywords` for popups whose label text is stable. The runtime only hides a matched node when it resolves to an overlay-like, footer, subscription, sharing, or social container.
3. Avoid broad selectors such as `[role="dialog"]`, `[aria-modal="true"]`, `[class*="cookie"]`, `[class*="popup"]`, or `[class*="modal"]` unless they are narrowed by a site-specific parent.
4. If a generated wrapper was copied from another site, keep legacy selectors behind host checks or remove them from the template profile.

Use `purify.urlNormalizationRules` for compatibility repairs as well as language-prefix cleanup. If a subdomain or routed product page is confirmed to load but render white in ArkWeb, add an exact `[from, to]` repair to a WebView-compatible equivalent and verify the clicked path on device.

---

### Full Config Schema

```typescript
interface SiteProfile {
  siteName: string               // Display name
  siteRoot: string               // Canonical origin (e.g. "https://murmansk.travel")
  homeLink: SiteLink             // Language-keyed home URLs
  enableTranslation: boolean     // Show translate toggle in toolbar
  enableMenu: boolean            // Show navigation menu (not yet wired in Template)
  enablePurify: boolean          // Run purify script on page load
  enableGestures: boolean        // Edge swipe back gestures
  toolbar: ToolbarConfig
  translation: TranslationConfig
  purify: PurifyConfig
  menu: SiteMenuItem[]
}

interface SiteLink {
  ru?: string
  en?: string
  zh?: string
}

interface ToolbarConfig {
  height: number                 // Toolbar pixel height
  titleLineHeight: number        // Title line height
  iconSize: number               // SVG icon size
  slotSize: number               // Touch target size
  groupSpacing: number           // Gap between icon groups
  showRefresh: boolean
  showHome: boolean
  showTranslation: boolean
  title: string                  // Center title text
}

interface TranslationConfig {
  targetLanguage: string         // e.g. "chinese_simplified"
  sourceLanguage: string         // e.g. "ru"
  ignoreClasses: string[]        // CSS classes to skip during translation
  ignoreTags: string[]           // HTML tags to skip
  cdnUrls: string[]              // translate.js CDN URLs (tried in order)
}

interface PurifyConfig {
  hideSelectors: string[]        // CSS selectors to hide via display:none
  hideTextKeywords: string[]     // Text content keywords that trigger parent hiding
  urlNormalizationRules: string[][] // [from, to] pairs to fix double-lang-prefix URLs
}

interface SiteMenuItem {
  id: string
  title: string
  icon: string                   // Emoji or icon reference
  link: SiteLink
  children: SiteMenuItem[]       // Nested sub-items
}
```

---

## Current Sites

| Domain | Config File | Notes |
|--------|------------|-------|
| `murmansk.travel` | `domains/murmansk.travel.json` | Full config: purify rules, menu, translation |
| `pfc-cska.com` | `domains/pfc-cska.com.json` | Minimal: site name + home link only |
| `www.tutu.ru` | `domains/www.tutu.ru.json` | Minimal: site name + home link only |

---

## Module Details

### ConfigLoader (`modules/config/ConfigLoader.ets`)

- Loads JSON from `rawfile/profiles/` via `resourceManager.getRawFileContent`
- Caches per domain (subsequent loads skip file I/O)
- Extracts domain from URL via regex (`https?:\/\/([^\/]+)`)
- Subdomain config loaded only when hostname has 3+ parts (e.g. `sub.example.com`)

### WebContainer (`modules/web/WebContainer.ets`)

- Owns the `Web` component and `webview.WebviewController`
- Enables the modern WebView features commonly required by third-party SPAs: JavaScript, DOM storage, database storage, online images, and mixed content mode
- Repairs main-frame navigations through `NavigationController.normalizeUrl()` before ArkWeb continues to a known-bad URL
- `onPageEnd` flow:
  1. Inject `purifyScript` (if present) — defines `window.__arkPreparePage`
  2. Inject `translateScript` (if present) — defines `window.__arkPrepareTravelPage`
  3. Call `__arkPrepareTravelPage` (which internally calls `__arkPreparePage`) or fallback to `__arkPreparePage` alone
  4. If translation enabled, call `executeTranslation('chinese_simplified')`
- `onExitToDesktop` callback: delegates to parent @Entry page for `terminateSelf()` via `getUIContext().getHostContext()` — child @Components cannot call this directly

### TranslateScript (`modules/translate/TranslateScript.ets`)

Generates a self-executing JS IIFE that provides:
- `window.__arkPrepareTravelPage()` — calls `__arkPreparePage()` first, then hides translate artifacts
- `window.__arkApplyTranslation(lang)` — configures translate.js, sets up MutationObserver + interaction hooks
- MutationObserver: re-translates on DOM changes (debounced 280ms)
- Interaction hooks: click/touchend/hashchange trigger re-translation
- History wrapping: pushState/replaceState normalize URLs and trigger re-translation
- CDN loading with fallback: tries URLs in order
- `ensureImageScrollFix()`: handles vertical scroll on images/galleries with inertia animation

### PurifyScript (`modules/purify/PurifyScript.ets`)

Generates a self-executing JS IIFE that provides:
- `window.__arkPreparePage()` — runs all hide functions
- `hideSocialSectionStable()`: social link cluster detection, nav element protection, footer shell awareness, delayed re-runs (400/1200/2500ms)
- `hideBadLinks()`: hides known Murmansk ad banners only on `murmansk.travel`, delayed re-runs (200/500/1000/2000/4000ms)
- `hideBottomNavigation()`: footer detection via signature text + structure, delayed re-runs (300/900/1800/3500ms)
- `hideByTextKeywords()`: keyword matching on text nodes with nav protection and conservative container selection, including overlay-like popup detection
- `normalizeUrls()`: applies configured URL repair rules to all anchor and area links, including double-language prefixes and known ArkWeb-incompatible subpages

Both scripts use `__arkBootstrapped` / `__arkPurifyBootstrapped` guards to prevent re-definition on repeated injection, but the `preparePage` / `prepareTravelPage` functions are safe to call multiple times.

---

## Key Differences from IndexOriginal

| Aspect | IndexOriginal (Hardcoded) | Template (Config-Driven) |
|--------|--------------------------|-------------------------|
| Config | All values inline in ArkTS | JSON profiles, loaded at runtime |
| Translation JS | Single ~900-line string constant | Generated by `TranslateScript.generate()` from config |
| Purify JS | Mixed into translation script | Separate `PurifyScript.generate()` |
| Script injection | One `runJavaScript` call | Two scripts: purify first, then translate |
| Exit behavior | `getUIContext().getHostContext()` direct | Callback `onExitToDesktop` to parent @Entry |
| Multi-site | No (murmansk.travel only) | Yes, via domain config files |
| Back gesture | Inline in page | `GestureHandler` class |
| Navigation | Inline `NavigationController` | `NavigationController` class |
| Adding a site | Code changes required | Add JSON config + Index card only |

---

## Troubleshooting

### Bottom bar not hiding
- Ensure `purifyScript` is being injected (check `enablePurify: true` in config)
- The `__arkPreparePage` function must be called after `purifyScript` injection — check WebContainer `onPageEnd` flow

### Translation not working
- Check `enableTranslation: true` in the merged config
- Check `translation.cdnUrls` is non-empty
- `translateScript` is generated only when `enableTranslation` is truthy

### App not exiting on back press at home
- `WebContainer` uses `onExitToDesktop` callback, not direct `terminateSelf()`
- Ensure the parent page (Template.ets) provides this callback using `getUIContext().getHostContext()`

### Config not loading for new domain
- JSON file must be at `rawfile/profiles/domains/{exact-domain}.json` (e.g. `www.tutu.ru.json`)
- Domain is extracted from the router param URL, must match filename exactly
- Check device logs: `[ConfigLoader] No domain config for: {domain}`

### Homepage breaks after hiding popup or cookie UI
- Remove broad modal/cookie/cashback selectors from the domain profile first.
- Reproduce with source and post-purify screenshots, then add back only exact selectors or `hideTextKeywords` entries that resolve to overlay-like containers.
- Check copied template rules. Site-specific selectors such as Murmansk billboard/widget hiding must be host-gated.

### Clicked subpage renders white
- Confirm logs show `onOverrideUrlLoading`, `Page begin`, and `Page end`; a completed load with a blank screenshot usually means rendering/runtime compatibility, not necessarily a 404.
- Fetch or inspect the target HTML when possible to distinguish broken content from ArkWeb rendering failure.
- Add an exact `purify.urlNormalizationRules` repair from the failing URL to a compatible URL, rebuild, deploy, click through from the original entry point, and capture a screenshot.
