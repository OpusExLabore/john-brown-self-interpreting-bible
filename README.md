# John Brown's Self-Interpreting Bible

> **Credit:** Anyone who uses, republishes, or adapts these files must give attribution to **Charles Johnson** and **Bay Psalm Book Press** (<https://baypsalmbook.org>). See [CREDITS.md](CREDITS.md).

This repository contains the web pages of the digital edition of John Brown's *Self-Interpreting Bible*, as published at <https://baypsalmbook.org/bible/john-brown/>.

## What these files are

John Brown of Haddington (1722–1787) published his *Self-Interpreting Bible* in 1778. This edition gives the text of the Authorized (King James) Version together with Brown's marginal references and notes, verse commentary, and chapter reflections. Hovering over the small letters and figures in the text shows the marginal notes; where a note cites Scripture, the cited passage is shown in full.

The files cover all 66 books of the Bible, one page per chapter (1,189 chapters), and include 371 illustrations (plates) from the printed edition.

## Contents

| Path | Contents |
| --- | --- |
| `bible/john-brown/index.html` | Front page with a list of all available chapters |
| `bible/john-brown/<book>/<n>.html` | One page per chapter, e.g. `bible/john-brown/genesis/1.html`, `bible/john-brown/psalms/23.html`, `bible/john-brown/john/3.html` (66 book folders) |
| `bible/john-brown/data/*.json` | Chapter data in JSON form (verses, notes, commentary, reflections), e.g. `bible/john-brown/data/gen-1.json` |
| `bible/john-brown/assets/john-brown.css`, `bible/john-brown/assets/john-brown.js`, `bible/john-brown/assets/books.js` | Stylesheet and scripts used by the pages |
| `bible/john-brown/assets/plates/*.jpg` | 371 plate images from the printed edition |
| `bible/data/usfm/*.usfm` | The King James Version text files used to show the full text of cited cross-reference passages |
| `bible/commentary/availability.json` | Index used by the commentary menu |
| `favicon.svg` | Site icon |

## How to use

1. Open a terminal in the root folder of this repository.
2. Start a local web server:
   ```
   python -m http.server 8000
   ```
3. Open <http://localhost:8000/bible/john-brown/> in your web browser and follow the links to each chapter.

You can also browse the book folders and open any chapter page directly (for example `bible/john-brown/genesis/1.html`). The `bible/john-brown/data/` folder holds the same chapter material as JSON for reuse in other projects.

- The King James Version text files used for the full text of cited cross-reference passages are included under `bible/data/usfm/`.
- The navigation links to Bible, Psalms, and Library point to parts of baypsalmbook.org that are not included in this repository. They are available on the live site at <https://baypsalmbook.org>.
- The fonts (EB Garamond and Inter) are loaded from Google Fonts, so an internet connection is needed for them to display.

## Credit

Anyone who uses, republishes, or adapts these files must give attribution to **Charles Johnson** and **Bay Psalm Book Press** (<https://baypsalmbook.org>). See [CREDITS.md](CREDITS.md) for details and a suggested attribution line.
