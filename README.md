# FCC CHEM 3A Virtual Lab Hub

Interactive simulations of the Fresno City College CHEM 3A lab manual experiments (Fall 2026, department and Dr. Dan editions).
Students collect their own data by reading the instruments, do the calculations (checked step by step, answers only after
three tries), answer the questions, and print two PDFs that match the manual's Data and Results pages.

- Hub: `index.html` (every lab, its manual edition, a full simulation or linked practice activities)
- Instructor guide: `faculty.html` (assigning, optional report collection with `?to=`, reading reports, integrity features)
- Shared toolkit: `shared/lab.css`, `shared/lab.js` (station chrome, balance, scale reader with parallax, fill-to-the-mark,
  answer checker with the 3-try rule and the ×10ⁿ helper, questions with locked samples, report station)
- First-time tour in every lab (🧭 Tour button replays it): `shared/lab.js` sets it up; each lab page loads the shared `games/brand/tour.v1.js`.
- After changing `shared/lab.js` or `shared/lab.css`, raise the `?v=` number on their links in every page, so browsers fetch the new files.
- Labs: `labs/<id>/index.html` (0a, 1a, 2a, 5a, 9a so far). Each has `selfTest()` in the console; `?reset=1` starts over.
- Lab skills: `skills/reading/` (reading analog scales)
- Report collector template for instructors: `tools/collect-reports.gs` (Google Apps Script)

Created by Dr. Dan Kwasniewski, Fresno City College. Free for instructors and students to use.
