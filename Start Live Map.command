#!/bin/zsh
cd -- "${0:A:h}" || exit 1
print "Starting Brighton & Hove City in view"
print "When the server is ready, open http://localhost:5173"
print "Keep this window open for live public-feed checks. Press Ctrl+C to stop."
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute MAP_INTEREST --local --config wrangler.local.json --persist-to .wrangler/state --file drizzle/0000_map_interest.sql || exit 1
npm run dev -- --port 5173
