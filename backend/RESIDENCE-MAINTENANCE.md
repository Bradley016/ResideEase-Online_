# Residence maintenance and notifications

For an existing installation, keep your `.env`, run `npm run db:migrate`, and restart the API. This migration adds a nullable maintenance residence link, a unique maintenance-person-per-residence index, and persistent notifications. It preserves existing users, rooms, tickets, and your additional student identification and consent fields. New installations can run `npm run db:init`.

## Admin workflow

Create maintenance staff with `{name,email,password,role:"maintenance",propertyId}`. Admin accounts do not require a residence. `GET /properties` includes residences with no rooms, plus `maintenance_staff_id` and `maintenance_staff_name`. `GET /staff?propertyId=123` returns eligible maintenance staff for that residence.

Use `PATCH /staff/:id/residence` with `{propertyId}` to link an existing maintenance account; `{propertyId:null}` unlinks it. One maintenance person serves one residence. A residence cannot have two maintenance people. Moving or unlinking staff is blocked while they have active assigned tickets outside the new residence. Reassign or complete those tickets first.

Existing maintenance staff start unlinked and must be assigned through Administration. Maintenance staff may view, comment on, and update tickets only in their assigned residence. Admins retain access to all residences. Only admins can assign or unassign tickets; the assignee must be the maintenance person for the ticket's residence. Use `assignedTo:null` to unassign a ticket.

## Notification delivery

Assignments and notifications commit together in a database transaction. Re-saving the same assignee or changing only ticket status does not create duplicate notifications, including concurrent saves.

The authenticated notifications endpoint returns the latest 50 items and a total unread count. Only the notification owner can mark it read. Old residence notifications are hidden when a staff member moves residences.

The frontend checks every 30 seconds while visible, on focus, and when opening or refreshing the panel. Notifications remain saved when the person is offline and appear when they next sign in. This implementation provides in-app notifications; it does not send email, SMS, or device push alerts.

## Verification

Run `npm test` with `TEST_DATABASE_URL` or `DATABASE_URL` configured. The tests create and remove a separate generated schema, never clear application tables, and cover residence access, assignment validation, notification ownership, unread/read tracking, deduplication, concurrent requests, existing staff linking, and transaction rollback. The database role needs permission to create and drop the temporary test schema.
