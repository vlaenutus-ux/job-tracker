# Job tracker

Phone-friendly web app that reads and updates a private Google Sheet through an Apps Script API.
The page holds no job data. Sign-in with an allow-listed Google account is required.

Before deploying: fill `CONFIG.API_URL` and `CONFIG.CLIENT_ID` at the top of the script in `index.html`,
and bump `CACHE` in `sw.js` on every release.
