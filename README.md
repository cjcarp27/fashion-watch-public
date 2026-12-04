# Fashion Watch Tracker: website source

This is the source code of the Fashion Watch Tracker website, a database of exploitation and abuse
incidents in the fashion industry. It is published so that anyone who uses the site can read and reuse
the code that runs it, as its license requires.

This repository holds the website only. The data behind it (the news incidents and the research cases)
lives in a private database and is not included here.

## What is here

| Path | What it is |
|---|---|
| `index.html`, `all-incidents.html`, `metrics.html`, `about.html` | The four pages |
| `static/` | Styles, scripts, icons and the world map outlines |
| `metrics.template.html`, `tools/make_metrics.py` | The Metrics page is generated: the script fills the template with a snapshot of the numbers |
| `tools/make_world_map.py` | Builds `static/world.json` from Natural Earth country outlines |

## Running it

The pages get their data from requests under `/api/` (`/api/incidents`, `/api/filters`, `/api/articles`,
`/api/research`), which the project's own server answers from its private database. That server and the
data are not part of this repository, so opened on their own the pages load but stay empty. The scripts in
`static/` show exactly what each request asks for and how the answer is displayed.

`tools/make_metrics.py` reads the private database and research file, so it only runs inside the private
project. It is included so the generated `metrics.html` can be understood and rebuilt.

## Copyright and license

The site is licensed under the GNU Affero General Public License, version 3 (see `LICENSE`).

- The page layout, `static/common.css` and the icon files with hashed names in `static/` come from the
  U.S. Press Freedom Tracker website (https://github.com/freedomofpress/pressfreedomtracker.us),
  copyright 2017-2026 Freedom of the Press Foundation, licensed under the AGPL 3.0. They were copied on
  2026-10-16 and adapted for this site. Fashion Watch is not affiliated with or endorsed by the U.S. Press
  Freedom Tracker or the Freedom of the Press Foundation.
- Everything else is copyright 2026 the Fashion Watch contributors, under the same license.
- `static/world.json` is derived from Natural Earth, which is in the public domain.

The license covers the code. It does not cover the news articles the site links to, which belong to
their publishers.

## Contact

fashionwatchtracker@proton.me
