# Lifework Clock — ライフワーククロック

> Visualize how you spend your 24 hours as an interactive SVG pie chart.

**Live demo**: https://sen.ltd/portfolio/lifework-clock/

---

## Features

- **24-hour SVG donut chart** — see your whole day at a glance
- **9 time categories** — Sleep, Work, Commute, Exercise, Meals, Hobby, Family, Self-care, Other
- **Add / edit / delete time blocks** with start hour, end hour, category, and label
- **Midnight-crossing blocks** — e.g. sleep from 23:00 to 07:00
- **Real-time validation** — shows total hours and highlights gaps or overlaps
- **Weekday / Weekend modes** — separate schedules for each
- **Preset schedules** — Office Worker, Remote Dev, Student
- **Stats panel** — bar chart of hours per category with percentages
- **PNG export** — save the clock as an image
- **JSON export / import** — back up or share your schedule
- **localStorage** — state persists across browser sessions
- **Japanese / English UI**
- **Dark / Light theme**
- **Zero dependencies, no build step**

## Getting started

```sh
# Clone and serve
git clone https://github.com/masaru87/lifework-clock.git
cd lifework-clock
npm run serve
# Open http://localhost:8080
```

## Running tests

```sh
npm test
# 50 tests across 11 suites — pure Node.js, no test framework install needed
```

## Project structure

```
lifework-clock/
├── index.html        # Single-page app shell
├── style.css         # Dark/light theme via CSS custom properties
├── src/
│   ├── clock.js      # Pure logic: blocks, validation, SVG geometry
│   ├── i18n.js       # ja/en translations
│   └── main.js       # DOM rendering, events, localStorage
├── tests/
│   └── clock.test.js # Node built-in test runner (node --test)
└── assets/           # Screenshot and media
```

## How time blocks work

Each block has:
- `start` — hour in `[0, 24)` (decimal supported, e.g. `7.5` = 07:30)
- `end` — hour in `(0, 24]`
- `category` — one of the 9 category ids
- `label` — optional text note

If `end < start`, the block crosses midnight (e.g. `start=23, end=7` = 8 hours of sleep spanning midnight).

## License

MIT — Copyright (c) 2026 SEN LLC (SEN 合同会社)

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/lifework-clock/
- 📝 dev.to: https://dev.to/sendotltd/visualizing-24-hours-as-an-svg-donut-clock-midnight-crossing-blocks-and-all-2l1a
<!-- /sen-publish:links -->
