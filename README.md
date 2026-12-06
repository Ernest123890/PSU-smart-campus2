# Smart Campus Service Request and Tracking System

Node.js + Express + SQLite.
- Students use the website (`/`) to submit and track requests.
- The admin uses a separate mobile app (built in Sketchware) that talks to the admin API:
  - POST /api/admin/login            body {"password":"..."}  -> {"token":"..."}
  - GET  /api/admin/requests         header Authorization: Bearer <token>
  - POST /api/admin/requests/:id/status   body {"status":1|2|3,"assignee":"..."}   (1 Assigned, 2 In progress, 3 Resolved)
  - POST /api/admin/logout

## Run on your computer
1. Install Node.js 22.13 or newer
2. `npm install`
3. `npm start`  (default admin password is admin123; set ADMIN_PASSWORD to change it)

## Put it online (Render free)
Build `npm install`, start `npm start`, free instance. Env vars: ADMIN_PASSWORD (strong), NODE_ENV=production.
In production the server refuses to start without ADMIN_PASSWORD. After 5 wrong passwords an IP is locked out for 15 minutes.
