# What do I do first? — All work redesign

A responsive redesign of the studio's **All work** screen. It reads the supplied `data/work-items.json` and `data/people-and-clients.json` files at runtime; search, filters, grouping and sorting operate on that data.

   deployed link : https://frontend-assignment-wine-nine.vercel.app/
   
## The 3 questions this screen answers

1. **What is late or stuck?** The summary cards and urgency groups surface overdue and blocked work first.
2. **What should I do first today?** A ranked “Do these first” queue puts late and blocked work ahead of today's deadlines and urgent jobs.
3. **What is waiting on someone else, and who owns it?** The “With client” view plus grouping by client or owner makes hand-offs and responsibility visible.

## What changed and why

- **Removed:** the visually uniform 9-column table and decorative controls that did not do anything. Client and brand are combined, with type shown beneath; all original job fields remain available in the table or mobile cards.
- **Grouped:** jobs by urgency by default (Overdue, Blocked, Due today, With client, Due later, Done). Groups can be collapsed, and the list can also be grouped by client or owner. Each job appears once.
- **Moved:** the ranked attention queue sits above the full list, directly below the summary numbers. Search, filters, grouping and sorting stay together in the list toolbar. On phones, each row becomes a readable task card; every card shows status and all four priority levels (Urgent, High, Normal and Low).

## Run locally

The page uses `fetch`, so serve this folder rather than opening `index.html` directly:

```bash
python3 -m http.server 8000   # or: npx serve .
```

Open <http://localhost:8000>.

## Try the states and interactions

- Demo bar: **Normal (50)**, **Empty (0)** and **Overloaded (250)**. URL alternatives: `?state=empty` and `?state=overloaded`.
- Click Overdue, Blocked, Due today or With client summary cards to filter the list.
- Search, filter by client/status/priority, group by urgency/client/owner, and sort by urgency or due date.
- Switch light/dark theme; the first visit follows the operating-system preference.
- The attention queue shows the top items first and provides a “See all” action; long groups support show-more/pagination.

## Data and implementation

No source data fields were added or changed. The overloaded demo repeats the 50 supplied records five times and adds runtime-only suffixed IDs so repeated rows remain distinguishable. The app is plain HTML, CSS and JavaScript; no build or install step is required.

## AI use

I used an AI assistant to review the initial design against the brief, identify missing states and interactions, and help implement and refine the interface. I checked the supplied data and made the prioritisation and grouping decisions myself. I reviewed the implementation for the required laptop/phone layouts, both themes, and normal/empty/overloaded data paths before submission.

For the fuller rationale and prioritisation rules, see [NOTE.md](NOTE.md).
