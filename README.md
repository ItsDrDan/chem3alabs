# FCC CHEM 3A Virtual Lab Hub

Interactive simulations of the Fresno City College CHEM 3A lab manual experiments (Fall 2026, department and Dr. Dan editions).
Students collect their own data by reading the instruments, do the calculations (checked step by step, answers only after
three tries), answer the questions, and print two PDFs that match the manual's Data and Results pages.

- Hub: `index.html` (every lab, its manual edition, a full simulation or linked practice activities)
- Instructor guide: `faculty.html` (good uses, assigning, make-up links, optional report collection with `?to=`, privacy, reading reports, integrity features)
- Instructor handouts: `handouts/<lab>.md` (editable source, CC BY 4.0) and `handouts/index.html` (print page). Rebuild with `~/.local/node/bin/node tools/build-handouts.js`.
- Anonymous practice stats: `shared/track.js` (same as the 1A and 3B hubs; game `chem3alabs`, course `3A`). `stat()` and `statTech()` in `shared/lab.js` send one record per answer box and per technique-summary row. No names or answers. Only from itsdrdan.github.io, and never with Do Not Track.
- Credits and license: `credits.html` (license, sources for each lab). Accessibility statement: `accessibility.html`
- Shared toolkit: `shared/lab.css`, `shared/lab.js` (station chrome, balance, scale reader with parallax, fill-to-the-mark,
  answer checker with the 3-try rule and the ×10ⁿ helper, questions with locked samples, report station)
- First-time tour in every lab (🧭 Tour button replays it): `shared/lab.js` sets it up; each lab page loads the shared `games/brand/tour.v1.js`.
- After changing `shared/lab.js` or `shared/lab.css`, raise the `?v=` number on their links in every page, so browsers fetch the new files.
- Labs: `labs/<id>/index.html` (16 labs: 0a, 1a, 2a, 3a, 3z, 4a, 4b, 5a, 6a, 7a, 8a, 9a, 10a, 11a, 12a, 12b). Each has `selfTest()` in the console; `?reset=1` starts over.
- Lab skills: `skills/reading/` (reading analog scales)
- Report collector template for instructors: `tools/collect-reports.gs` (Google Apps Script). The "Send a copy" button works only with a collector URL listed in `REPORT_TO_OK` (top of the "instructor collection link" section of `shared/lab.js`). Instructors who host their own copy must put their own `/exec` URL there.

## What these labs are for

Make-ups after an excused absence (the report grade only) and practice and review. A virtual lab never counts as a
hands-on experiment under the CHEM 3A Course Outline of Record. It cannot replace the safety orientation or the lab practical.

## License and credits

Written by Daniel Kwasniewski (Dr. Dan), Fresno City College, for CHEM 3A, with AI assistance; reviewed by the author.

- **Text, questions, feedback and pictures:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), unless otherwise indicated. **Code:** MIT. See [LICENSE](LICENSE) and the [credits page](https://itsdrdan.github.io/chem3alabs/credits.html).
- **Not covered:** the Fresno City College name, ram logo and colors (`img/brand/ram.png`, `shared/fcc.css`); Dr. Dan's videos on YouTube (all rights reserved, linked, not part of the licensed text); the first-time tour script `tour.v1.js` (loaded from itsdrdan.github.io/games, not in this repo); items marked with their own license or status (the Exp 3z painting is public domain).
- **Attribution:** "CHEM 3A Virtual Lab Hub" by Daniel Kwasniewski (Dr. Dan), Fresno City College, https://itsdrdan.github.io/chem3alabs/, CC BY 4.0. Say what you changed.
- The labs follow the procedures and data tables of the FCC CHEM 3A lab manuals (department edition, FCC Chemistry Department, Fall 2026, and Dr. Dan's edition; the course outline names *Laboratory Experiments for Introductory Chemistry*, Gruet, Uvarov and Yates, Fresno City College, 2025). The manuals are not included, and the wording in the labs is new.
- Accessibility: [accessibility.html](https://itsdrdan.github.io/chem3alabs/accessibility.html) (WCAG 2.1 AA target, known limits, how to get help).

**To remix:** copy the repo (static files, no build step), remove the FCC branding, and set `REPORT_TO_OK` in `shared/lab.js` to your own collector URL (deploy `tools/collect-reports.gs`), or leave it empty to hide "Send a copy".
