# PawCare

PawCare serves the React application and Express API from one server:

- Application: `http://localhost:5000`
- API: `http://localhost:5000/api`
- Health check: `/api/health`

## Fresh installation and first admin

Follow these steps on the computer that will run PawCare:

1. Install Node.js, SQL Server (or SQL Server LocalDB), and the **ODBC Driver 17 for SQL Server**.
2. Extract the project ZIP. Do not copy or distribute an existing `.env` file; it contains private secrets and may contain computer-specific database settings.
3. Create an empty database in SQL Server, connect to it in SQL Server Management Studio (SSMS), and execute `database-schema-azure.sql` against that database. This is the complete SQL setup file: it creates the tables, payment reference/tender/change fields, appointment-services junction table, status-aware procedures and triggers, reference statuses, payment methods, and service catalog. It creates no users, groomers, customers, pets, appointments, or transactions. Run it only once against an empty database; it is not a reseed or upgrade script.
4. Generate two different secrets in PowerShell, running this command twice:

   ```powershell
   node -p "require('crypto').randomBytes(32).toString('hex')"
   ```

   Use one value for `SESSION_SECRET` and the other for `ADMIN_SETUP_TOKEN`. Keep both private.

5. Create a `.env` file in the project root:

   ```env
   DB_HOST=(localdb)\MSSQLLocalDB
   DB_NAME=PawCareDB
   API_PORT=5000
   SESSION_SECRET=<first-generated-value>
   ADMIN_SETUP_TOKEN=<second-generated-value>
   ```

   Replace the placeholder values. If you use a SQL Server instance other than LocalDB, set `DB_HOST` to that instance name. Production requires both secrets.

6. Open PowerShell in the project folder and install dependencies:

   ```powershell
   npm install
   ```

7. Start PawCare and leave the terminal open:

   ```powershell
   npm start
   ```

   The application will be available at `http://localhost:5000`.
   `npm start` builds the frontend before starting the server. Confirm `/api/health`
   returns `"status": "ok"` before using the deployment; it reports missing database
   migrations instead of allowing an incompatible schema to fail during normal use.

8. In a second PowerShell window, open the project folder and run this command to print the private first-admin setup link:

   ```powershell
   node -e "require('dotenv').config(); console.log('http://localhost:'+(process.env.API_PORT||5000)+'/admin-setup#token='+process.env.ADMIN_SETUP_TOKEN)"
   ```

   Open the printed link in a browser. Keep it private. The setup link only works while the database has no users.

9. Create the first admin account in the setup page, then sign in at `http://localhost:5000/login`. Use **User Management** to add groomers and cashiers; an admin can promote a cashier to admin. Staff all sign in through the Staff Login page.

The setup page removes the token fragment from the address bar after loading. The backend checks the token against `ADMIN_SETUP_TOKEN` and refuses first-admin registration after any user exists. Passwords are bcrypt-hashed before being stored in the database.

### Existing databases

`database-schema-azure.sql` is for an empty database only. This project now ships a single SQL file for fresh installations and does not include an upgrade path for older databases. Back up any existing database and migrate its data separately before switching to this schema.

## Run

```sh
npm start
```

Development mode runs the API with automatic restarts and the frontend with Vite hot reload:

```sh
npm run dev
```

Other useful command:

```sh
npm run build
```

Customer bookings are public. Customer, pet, and appointment records are created through the booking API and stored in SQL Server. There are no seeded demo accounts or booking/customer/pet records.

Requires the **ODBC Driver 17 for SQL Server**.
