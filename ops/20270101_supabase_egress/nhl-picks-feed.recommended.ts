// NOT IN THE LIVE REPO as deployed source. Recommended replacement for nhl-picks-feed.
// Keep returning a JSON array with the same fields. Limit rows to unpublished games and games
// from the last 3 days so the payload stops growing with the season.
// Apply only after checking ledger_lib/probalab.py and the GitHub Action still get the rows they need.
//
// Pseudocode for the query the current function runs against nhl_predictions:
//   .or(`status.eq.pre,date.gte.${threeDaysAgoIso}`)
//   .order("date")
