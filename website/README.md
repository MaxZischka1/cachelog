# Cachelog website

A small static site: plain HTML and CSS, one tiny script (fade-up on scroll). No framework, no build step, no CDNs, no tracking. Not deployed anywhere.

Pages: `index.html` (landing), `how-it-works.html`, `status.html` ("Under the hood": built, simulated, planned).

## Preview

```
cd website
python3 -m http.server 8793
```

Open http://127.0.0.1:8793/. Files also open straight from disk.

## Placeholders to replace before publishing

- **`hello@example.invalid`** is a placeholder address (the `.invalid` domain can never receive mail). It appears in the `mailto:` button on all three pages and in a visible note under each button. Replace the address, then delete the "Placeholder" notes.
- Page `<title>`/description copy has no domain or canonical URL; add them when hosting is chosen.
- No release date, price, customer or App Store link exists. Do not add any until they are real.

## Truth rules

The status page mirrors `docs/OPEN-ITEMS.md` and `README.md` in the app repo. Update both together. The radio add-on is simulated only and must keep its "Planned. Not finished." label until it works on real radios.

## Assets

- `assets/app-*.webp`: screenshots of the app's **web build** with the demo plan ("Cedar 07"), 640 px wide, 390x844 CSS px at 2x. They are not from an iPhone, and the page says so. Retake from the app, not from mock-ups.
- `assets/fonts/inter-latin.woff2`: Inter variable (SIL Open Font License), self-hosted.

## Accessibility

Semantic landmarks, skip link, visible 3 px focus outline, light and dark via `prefers-color-scheme`, reduced motion removes all animation. Contrast ratios (WCAG, computed):

| Pair | Ratio |
|---|---|
| Text on ground, light (#111113 on #FAFAF8) | 18.1:1 |
| Muted text, light (#45454B) | 9.1:1 |
| Small grey text, light (#5A5A61) | 6.6:1 |
| Text on ground, dark (#F5F5F4 on #0B0B0D) | 18.0:1 |
| Muted text, dark (#A3A3A8) | 7.8:1 |
| Small grey text, dark (#8C8C93) | about 5.9:1 |
| Button text on orange (#120A06 on #FF6A2B) | 6.9:1 |
| Phone frame edges (#8A8A90 light, #707078 dark) | 3.3:1 and 4.0:1 |

Orange is used only for the button, the status dot and the current-page underline; it never carries text on the page ground.

`_review/` holds local review screenshots and is git-ignored.
