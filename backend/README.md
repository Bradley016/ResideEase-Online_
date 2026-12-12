# ResideEase API

Express + PostgreSQL (plain `pg`) maintenance ticketing API.

## Setup
```bash
npm install
cp .env.example .env        # fill in DATABASE_URL and JWT_SECRET
createdb resideease         # or create it in pgAdmin
npm run db:init             # applies database/schema.sql
npm run dev
```

## Bootstrapping the first admin
Public sign-up only creates students. Create an account, then promote it once in psql:
```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```
Admins can then create properties, rooms and staff via the API.

## Routes (base: /api/v1)
| Method | Path | Access |
|---|---|---|
| POST | /auth/sign-up, /auth/sign-in | public |
| GET | /auth/me | any user |
| GET | /rooms | public |
| POST | /properties, /rooms, /staff | admin |
| GET | /staff | staff |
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
