# BAM's GTA 6 Leonida Field Guide: Xbox Edition

An unofficial fan guide for playing Grand Theft Auto VI on Xbox. It covers Xbox cheats and tips, early money, cars, police and heat, a sourced Leonida map, and a completion tracker.

This project is not affiliated with, endorsed by, or connected to Rockstar Games, Take-Two Interactive, or Xbox. Grand Theft Auto and GTA are trademarks of their owners.

## Live site

https://b9bam.github.io/bam-gta6-field-guide/

The site is static HTML, CSS, and JavaScript. There is no build step. All paths are relative, so the same files work at the GitHub Pages URL above.

## What you will find

- Xbox-only cheat codes, with a count of how many outlets list the same D-pad sequence
- Early money, cars, police, after-the-story tips, and a safety note
- A schematic Leonida map you can filter by region, category, and confirmed sources only
- A 177-item completion tracker: 83 map spots plus 94 named main story missions
- A Chapter 1 "What to do next" checklist (do Shirley's Rum before Tourist Trap)
- A "Seen on X, unconfirmed" list of leads that still need a second source

Facts are short summaries with links to the original reporting. Read those pages for the full writeups. This guide does not copy whole articles.

## Completion tracker

Tick a box to mark an item done. Progress is saved in this browser under the key `bam-gta6-field-guide-progress`, keyed by each item's stable id (for example `quest:get-shirleys-rum` or `car:queen-bee-paragon`).

Weekly updates should only append new rows to `data/items.json`. Existing ids must not be removed or renamed, so your checks survive an update.

Use **Export progress** and **Import progress** to move a JSON file between your Xbox browser, phone, and PC. Import replaces the progress stored on that device, after a confirm prompt.

## Sources

Reporting and location lists came from GamesRadar, PC Gamer, Polygon, Output Lag, GameSpot, Games.gg, Game8, Game Rant, Radar Leonida, Dot Esports, IGN, the GTA wiki, and individual posts on X. Each tip, pin, and cheat row links back to the source used.

Last checked Dec 5, 2026. Codes, locations, and payouts can change with patches. Your Cheats menu in the game is the final word.

## Change the site title

Edit `js/config.js` and change the `title` field. The browser tab, the page heading, and the footer all read that one value. If you also want this README heading to match, update the heading here.

## Header logo

The header looks for `assets/bam-logo.svg`. If that file is present, it is shown. If it is missing, the header shows a simple "BAM" text badge instead.

## Fonts and look

Headings use self-hosted Roboto Condensed, licensed under the SIL Open Font License 1.1. The license is in `fonts/OFL.txt`. Body text uses a normal system sans-serif stack for readability. The color theme is an original Vice City and Leonida sunset neon look. It does not use Rockstar's logo, the GTA VI wordmark, their artwork, or their fonts.

## Run it locally

From this folder:

```
python3 -m http.server 8080
```

Then open http://127.0.0.1:8080/ in a browser. Opening `index.html` as a file may block the data files.
