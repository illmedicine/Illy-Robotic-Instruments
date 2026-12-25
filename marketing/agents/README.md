# Marketing agents (draft-only)

The first agent builds a four-week content calendar from the library images
and the product catalogue. It writes drafts. It does not post anything.

## Files

- `plan_calendar.py`: builds the calendar. Run from the repo root:
  `python marketing/agents/plan_calendar.py`
- `calendar.json`: the entries, each with `status: "draft"`.
- `calendar.md`: the same entries as a table, with the copy for each one.
- `../products.py`: the product catalogue shared with `build_library.py`.

## How the rotation works

- Platform Manager, Echo Vue and DisCryptoBank take every other post slot,
  cycling in that order.
- The other products fill the remaining slots in catalogue order.
- Each Wednesday also gets a link card for the same product.
- Each Monday gets the stats card.

## Before anything is posted

1. Review `calendar.md` and approve or edit each entry.
2. Check each community's self-promotion rules before sharing there.
3. Publishing needs the account logins, so it stays a manual step until you
   decide how it should work.
