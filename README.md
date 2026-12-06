# BAM's GTA 6 Leonida Field Guide: Xbox Edition

An unofficial fan guide for playing Grand Theft Auto VI on Xbox. It covers Xbox cheats and tips, early money, cars, police and heat, a sourced Leonida map, a completion tracker, and a leads feed.

This project is not affiliated with, endorsed by, or connected to Rockstar Games, Take-Two Interactive, or Xbox. Grand Theft Auto and GTA are trademarks of their owners.

## Live site

https://b9bam.github.io/bam-gta6-field-guide/

The site is static HTML, CSS, and JavaScript. There is no build step. All paths are relative, so the same files work at the GitHub Pages URL above. Visitors do not need Node. The site does not load fonts, icons, analytics, or other files from a third party.

## What you will find

- Xbox-only cheat codes, each with button glyphs and a source line
- Early money, cars, police, and a safety note, stored in data/tips.json
- A schematic Leonida map you can filter by region and category
- A 177-item completion tracker
- A chapter control that hides later story until you ask for it
- A leads feed of posts that are still unconfirmed, newest first
- A sources page built from the data files

Facts are short summaries with links to the original reporting. Read those pages for the full writeups.

## Progress

Tick a box to mark an item done. Progress is saved in this browser under the key `bam-gta6-field-guide-progress`.

The saved document is version 2: `entries` maps each id to `{done, t}`, and `doneIds` mirrors the ids that are done so an older copy of the page can still read them. A version 1 file, or a bare list of ids, is converted on load. The key name does not change.

Use Export progress and Import progress to move a JSON file between browsers. Import merges by default. Replace asks you to confirm first. Both version 1 and version 2 files are accepted.

Sign in is not turned on. A later sync backend can implement the same `ProgressStore` interface in `schema/progress-store.js` without changing the merge rules.

## Licenses

Two licenses, on purpose:

- `LICENSE` is MIT for the code: HTML, CSS, JavaScript, and the schema tools. Copyright Mark Gottschalk.
- `LICENSE-CONTENT` is CC BY 4.0 for the guide text and the files in `data/`. Copyright Mark Gottschalk.

If you fork the guide, keep both notices. You can change the code under MIT and reuse the guide text under CC BY 4.0 if you credit Mark Gottschalk.

## Use this repo as a template or a fork

1. Make a free GitHub account if you need one.
2. Open this repo and choose Fork, then Create fork. A free account needs the fork to stay public for GitHub Pages.
3. In the fork, open Settings, then Pages. Under Build and deployment, set Source to Deploy from a branch. Choose branch `main` and folder `/` (root). Save.
4. Wait up to 10 minutes. The site is at `https://YOUR-NAME.github.io/REPO-NAME/`. If it does not publish, make a small commit on `main`.
5. Make it yours. Edit `js/config.js` (`title`, `pagesUrl`, `storageKey`, `accounts`). Edit the canonical, Open Graph, and X card URLs in `index.html`. Replace `assets/bam-logo.svg`, the favicon, and `assets/og-image.png`. Update the title in this README.
6. Keep progress separate. A fork on another username is already a different site, so its browser storage is separate. Two projects under the same username share one site origin, so change `storageKey` to a unique value. Leave `accounts.enabled` false unless you add your own backend.
7. Use Sync fork when you want new tips from this repo. The weekly refresh runs here, not on forks.

The same steps are on the Adopt this page in the guide. Leave the unofficial fan disclaimer in the footer.

## Edit the data files

Weekly updates only touch `data/`. They do not edit `index.html`, `css/`, `js/`, or `js/config.js`.

- Append rows. Never rename, reuse, or delete an id. Set `retired` to true instead of deleting.
- Every item, cheat, tip, and lead needs a `sources` list: `source_name`, `source_url`, and `checked_date`. Open the page first. Do not guess a URL.
- Set `unlock_chapter` only when the source text names the chapter. Otherwise use null.
- Cheats and inputs use Xbox tokens only.
- Leads go in `data/x-leads.json` with `status` `unconfirmed`, one source, `added_date` set to today, and `confirmed_date` null. Newest `added_date` shows first.
- `verified` means a second page on a different domain states the card's claim. Copy that sentence verbatim into `evidence`, and set `evidence_url` plus `evidence_checked_date` on that source. A paraphrase or a matching title is not enough.
- A second opened source from another domain can flip a lead to `confirmed` when that page states the claim and you store the quote. Set `confirmed_date` and `verification_status` to `verified`. The same id stays in the feed.
- Promotion into Money, Cars, Police, or another section is a separate edit: set `promoted_section`. Do not create a second id.
- `early_win` is optional. Set it true only on a spoiler-safe row for the current chapter. A missing flag means false.
- Run `python3 schema/validate_data_v2.py data --previous PATH_TO_PREVIOUS --today YYYY-MM-DD` before you commit. Any error stops the commit.
- Write `data/meta.json` `last_refresh` and counts last.

## What a login backend would need

Launch does not sign anyone in. When a backend is added later:

- Set `accounts.enabled` to true and `accounts.provider` in `js/config.js`.
- Implement `ProgressStore` from `schema/progress-store.js`: `isAvailable`, `getSession`, `signIn`, `signOut`, `load`, and `save`. Throw `AuthError`, `NetworkError`, `ConflictError`, or `QuotaError` by those names.
- Do not merge inside the backend. The app calls `mergeProgress`.
- Load the provider code only after the person opens Sign in, or when a session is already stored.
- Show a short privacy note only while accounts are on. It should say that checked items and the chapter are what gets stored. Do not add an age line unless Mark asks for one.
- `deleteAll` is required if the backend keeps personal data.

## Fonts and look

Headings and body text use a system font stack. No font file is downloaded with the page. The colors are an original night-purple and sunset palette. The guide does not use Rockstar art, the GTA wordmark, or Xbox logo artwork. Button glyphs are simple original shapes.

## Run it locally

From this folder:

```
python3 -m http.server 8080
```

Then open http://127.0.0.1:8080/ . Opening `index.html` as a file can block the data files.

Schema checks need `jsonschema` (`pip install jsonschema`). That tool is for editors, not for people reading the site.
