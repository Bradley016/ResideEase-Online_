# ResideEase API

Express + PostgreSQL (plain `pg`) maintenance ticketing API.

## Setup
```bash
npm install
cp .env.example .env        # fill in DATABASE_URL and JWT_SECRET
createdb resideease         # or create it in pgAdmin
npm run db:init             # applies schema and all idempotent migrations
npm run dev
```

## Bootstrapping the first admin
Public sign-up only creates students. Create an account, then promote it once in psql:
```sql
UPDATE users
SET role = 'admin',
    login_number = 'ADM-' || lpad(id::text, greatest(6, length(id::text)), '0')
WHERE email = 'you@example.com';
```
Admins can then create properties, rooms and staff via the API.

## Residence rooms and student roster
Add a residence with its total room capacity in the administration page, then upload a CSV or `.xlsx` roster with these columns: `Name`, `Student Number`, `Email`, `Residence`, and `Room Number`. The residence column must match a property name. Keep student numbers as text in Excel to preserve leading zeroes. Uploads register the allocated room labels and replace roster entries for each residence represented in that file. Each room can be allocated to one student.

The sign-up page loads residences directly from the properties table, including residences with no room rows yet. Until a roster is uploaded, a student can create a provisional account and select a residence; the room is assigned and the account verified when their name, student number, email, residence, and room match the roster. Once a roster exists, all five details must match to register.

Property names are unique regardless of capitalization or repeated whitespace. Existing installations should run `npm run db:migrate` to synchronize the schema, consolidate case-only duplicate properties when safe, and backfill residence data. If a duplicate residence has conflicting room labels or multiple assigned maintenance accounts, the migration stops and reports the conflict instead of discarding data.

Administrators sign in with their generated `ADM-######` number; maintenance staff use `STAFF-######`; students use their student number.

## Routes (base: /api/v1)
| Method | Path | Access |
|---|---|---|
| POST | /auth/sign-up, /auth/sign-in | public |
| GET | /auth/me | any user |
| PATCH | /auth/profile | admin; requires current password |
| GET | /rooms | public |
| GET | /auth/registration-options | public; properties, rooms, roster status |
| POST | /properties, /rooms, /staff | admin |
| GET | /staff | staff |
| GET | /students | admin |
| POST | /students/roster | admin; CSV or `.xlsx` roster upload |
| DELETE | /users/:id | admin; student or maintenance accounts |
| POST | /properties | admin; requires name and roomCount |
| POST | /tickets | any user |
| GET | /properties | admin; includes residences without rooms |
| PATCH | /staff/:id/residence | admin |
| GET | /notifications | current user's notifications |
| PATCH | /notifications/:id/read | notification owner |
| GET | /tickets (filters: status, priority, category, assignedTo=me) | students see own; maintenance see their residence; admins see all |
| GET | /tickets/:id | owner or staff |
| PATCH | /tickets/:id (status, priority, assignedTo) | staff in scope; only admins can assign |
| POST | /tickets/:id/comments | owner or staff |

See [RESIDENCE-MAINTENANCE.md](RESIDENCE-MAINTENANCE.md) for migration, assignment, notification, and testing instructions.
