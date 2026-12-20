# Note: "What do I do first?"

## The 3 questions (10 am, opening All work)

1. **What is late or stuck?** Overdue and blocked work. Answered by the first two summary cards and the "Overdue" and "Blocked" groups.
2. **What do I do first today?** A ranked "Do these first" queue (late and blocked, then due today, then urgent) with *how many days late* on every card.
3. **What is waiting on someone else, and who has it?** The "With client" card and group, plus *Group by owner* and *Group by client*, where every group header shows its own overdue and blocked counts.

## What I removed

- The 9-column table where every row looked the same. Client and brand now share one cell, and type sits under the brand.
- Decorative chrome: the help card, workspace switcher, "Live workspace data" label, footer tagline, card arrows and icons that looked clickable but did nothing, and the ALL-CAPS kickers.
- Visual noise on routine rows: in the desktop table, Normal and Low use quiet text while Urgent and High get coloured pills. Mobile cards show all four priority levels so the information is not lost on smaller screens. Done rows are struck through and muted.
- Nothing the person needs was dropped. Every field (id, title, client, brand, type, status, priority, owners, due) is still on each job.

## What I grouped

- **Summary cards are filters**: Overdue, Blocked, Due today, With client. One click shows exactly those jobs, and the card count always equals the list count.
- **The list is grouped by urgency by default** (Overdue, Blocked, Due today, With client, Due later, Done), each group collapsible with its own count. Done is collapsed. Alternatives: group by client, by owner, or flat.
- **Each job appears once** in urgency groups. A job that is both blocked and late sits under Overdue, and the Blocked group says "1 more listed above" so the counts reconcile.

## What I moved

- The ranked queue now sits directly under the four numbers, above the full list. It shows the top 6 (3 on phones) and always says "Top 6 of N" with a **See all N** button, so nothing is hidden.
- Sorting is now explicit ("most urgent", "due soonest", "due latest") instead of a mystery arrow.
- The data-state switch moved into a dashed, labelled **Demo** bar so it reads as a review tool, not product UI (`?state=empty` and `?state=overloaded` also work).

## States and scale

- **Empty**: zeros, calm copy, toolbar hidden. **No match**: says why and offers *Clear filters*. **Overloaded (250 jobs)**: pages of 10 per group (25 when flat) with "Show more / Show all", and only one layout (table or cards) in the DOM at a time.

## Data

No fields added or changed. The overloaded state is 5 copies of the 50 jobs with runtime-only suffixed ids (`WRD-128-2`).

## Type and consistency

One scale (12/13/14/18/30/32px), one spacing scale (4 to 32), two radii. The previous 8 to 10px text is gone, and greys were darkened to pass contrast in both themes.

## How I used AI

I used an AI assistant to review my first version against the brief, then to rebuild it. I read the data myself to check the numbers (10 overdue, 4 blocked, 5 due today, 8 with client). I reviewed the responsive breakpoints and the normal, empty and overloaded rendering paths, and checked the JavaScript for syntax errors. Before submission, verify the page in a browser at desktop, tablet and phone widths in both themes; do not treat this note as a substitute for that final visual check. Product decisions (what counts as "needs attention", keeping client-review out of it unless late) were mine.
