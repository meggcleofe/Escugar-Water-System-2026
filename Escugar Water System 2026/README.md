# Escugar Water System 2026

- GitHub owner: [meggcleofe](https://github.com/meggcleofe)
- Supabase organization: Escugar Water System
- VS Code folder: Escugar Water System 2026

Open the included Escugar Water System 2026.code-workspace file in VS Code. Select a project under Escugar Water System for the connection steps below.

## Try the demo on Windows
Extract the ZIP. Open the extracted folder in VS Code. In its terminal run:

    py -m http.server 8112 --bind 127.0.0.1 --directory web

Alternatively use python instead of py, or use VS Code Live Server on web/index.html.
Visit http://127.0.0.1:8112 and choose Open demo. Use fictional details only.
Try Customers → Add customer → Billing → Save unpaid bill → Record payment → Print / Save PDF.
Demo changes stay in this browser. Clear site data to reset. Demo records never upload to Supabase.

## Connect your Supabase project
1. Use a fresh development project or review setup.sql against existing tables first. It creates new tables and does not migrate existing records. Run setup.sql once in the Supabase SQL Editor.
2. Create a confirmed email/password user in Authentication → Users. Copy the user's UUID. Run the final commented INSERT from setup.sql separately, removing the leading comment marks and replacing the placeholder with the UUID. Only add trusted staff. Each administrator has access to all customers. Disable public signups for this internal site.
3. In web/config.js replace both empty strings. Example:

       const projectURL = 'https://YOUR-REF.supabase.co', publishableKey = 'sb_publishable_REPLACE_ME';

   Use the project URL and publishable key from Supabase. Never include a secret key, service role key, database password or admin password. The live app loads supabase-js v2 through jsDelivr and needs internet access.
4. Reload the local site. Verify that it asks for credentials. Test with fictional data and check rows in the Table Editor. Confirm that a second user outside water_admins cannot read or write records. Test duplicate months, incorrect payment amounts, sign-out and printing before entering customer information.
5. For Cloudflare Pages, deploy only the contents of web as static files, with index.html at the root. Use HTTPS. Keep backups and restrict project access.

## Design
The HTML entry points share app.js and style.css. Each bill stores a manually entered reading and peso total. One bill per customer per month. A matching full payment means Paid, otherwise Unpaid. The payment record is the single source of status. Staff can correct payment method and date. No partial payments, rate calculations, deletion or bill corrections in this version.
Receipts are generated from current records on demand. Print or save a PDF locally. No files are uploaded to Storage. Later edits to customer details or payments affect reprints. Keep a PDF for an unchanged copy. Sample receipts are for internal tracking.
Designed for a small customer list. Each page loads all accessible records. For larger data sets, move filtering to the server.
Run node test.cjs from the extracted directory with Node 20+ for a simulated demo workflow test. This test uses a mock DOM and no live credentials.
