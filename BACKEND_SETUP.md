# Run Saaf Karachi without Supabase

The site now uses a Node.js server and a local SQLite database for accounts, private complaints, and the admin dashboard. When configured, the server sends email alerts through Resend. No Supabase SDK or browser-side secret is used.

## Start locally

1. Install Node.js 22 or later.
2. In PowerShell, open this project folder and run:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

3. Edit `.env`:
   - Set `ADMIN_PASSWORD` to a unique password with at least 16 characters. This creates the administrator account for `ADMIN_EMAIL` the first time the server starts.
   - For automatic email alerts, set `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL`. `REPORT_TO_EMAIL` is the destination inbox.
4. Start the site:

   ```powershell
   npm start
   ```

5. Open `http://127.0.0.1:3000/`. Do not use Live Server on port 5500; the site and API must share the Node server's origin.

New users can sign up and are signed in immediately. Reports require an account and are visible to their owner and the configured admin account. The admin dashboard is available at `admin.html` after the administrator signs in. Report photos and the SQLite database are stored in the ignored `data` folder, outside the server's public file list.

## Email and sharing

After a complaint is saved, the server sends an email to `REPORT_TO_EMAIL` if Resend is configured, attaching an uploaded photo when present. If no email provider is configured or Resend rejects the message, the complaint remains saved and the page says that the alert was not sent. The reporter can also choose the WhatsApp or email share link and press Send themselves. Automatic SMS and automatic WhatsApp delivery are not configured in this backend.

Keep `.env`, `data`, and `node_modules` private. Never put provider keys in `config.js` or any browser JavaScript. For production, use a Node-compatible host with persistent disk storage, HTTPS, and secure environment variables; set `NODE_ENV=production` and configure `TRUST_PROXY=1` only when running behind a trusted proxy.

Existing records in the old Supabase project are not copied into the new SQLite database. The site no longer connects to Supabase; the hosted project and its old data are left untouched.
