# Escugar Water System 2026

Escugar Water System is an internal web application for managing customer records, water bills, payments, and receipts. Authorized staff enter meter readings and bill amounts manually.

## Features

- Administrator sign-in through Supabase Auth
- Customer search by full name or unique account number, such as `WTR-000001`
- Monthly billing with manually entered meter readings and bill amounts
- Bill statuses of **Unpaid**, **Paid**, and **Overdue**
- Payment records with a payment method and unique receipt reference, such as `WR-000042`
- Printable receipts that can be saved as PDFs
- Change history for record edits and an audit log for administrator sign-ins

## Tech Stack

| Tool | Role |
| --- | --- |
| HTML, CSS, and JavaScript | Frontend |
| Supabase and PostgreSQL | Authentication and database |
| Google Apps Script | Email receipt processing when configured |
| Cloudflare Pages | Static site hosting |
| Visual Studio Code | Development |

## Supabase Setup

1. Open or create a development project under the **Escugar Water System** organization in Supabase.
2. For a new database, run `setup.sql` in the Supabase SQL Editor. If the project already contains tables or records, review the schema and use the applicable upgrade scripts.
3. In **Authentication → Users**, create a confirmed email and password user. Copy their user UUID.
4. At the bottom of `setup.sql`, find the commented `INSERT` for `water_admins`. Remove the comment marks, replace the placeholder with the user's UUID, and run that statement separately. Disable public signups and grant administrator access only to trusted staff.
5. In `web/config.js`, enter the project URL and publishable key.

   ```js
   const projectURL = 'https://YOUR-REF.supabase.co';
   const publishableKey = 'sb_publishable_REPLACE_ME';
   ```

   Keep Supabase secret keys, service role keys, database passwords, and administrator credentials out of frontend files and GitHub commits.

## Run Locally on Windows

Open `Escugar Water System 2026.code-workspace` in VS Code. From the project folder, run:

```powershell
py -m http.server 8112 --bind 127.0.0.1 --directory web
```

Open [http://127.0.0.1:8112](http://127.0.0.1:8112) and sign in with your administrator account. If `py` is unavailable, use `python` in the same command. You can also open `web/index.html` with VS Code Live Server.

## Billing Workflow

1. Add a customer or find an existing customer by full name or account number.
2. Create a monthly bill with the meter reading, total amount in pesos, and date the customer received the billing notice. The due date is set 10 days after receipt and moves to Monday if it falls on a weekend.
3. Record the full payment and select the payment method. A bill remains **Unpaid** through its due date and becomes **Overdue** afterward if no full payment is recorded.
4. Open the receipt to print it or save it as a PDF. Save a PDF at the time of payment if you need to preserve the original details, since reprints use current records.

This version supports one bill per customer per month. Automatic consumption and rate calculations, partial payments, and online payments are outside the current scope.

## Deploy to Cloudflare Pages

Set `web` as the directory to publish so `index.html` is at the root of the deployed site. Use HTTPS and test sign-in, billing, payments, and receipt printing with fictional records before adding real customer information. Verify that a signed-in user outside `water_admins` cannot read or write customer, billing, or payment records.