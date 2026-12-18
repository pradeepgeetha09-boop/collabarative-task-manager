# Commonplace

A collaborative task manager MVP for small teams. The frontend is React, Vite, and Tailwind CSS; the API is Express with MongoDB/Mongoose, JWT sessions, and role-based authorization.

## Features

- Account registration and login; passwords are hashed with bcrypt and API sessions use signed JWTs.
- Manager and team-member roles. Public signups are members by default; a manager invite code is required to register as a manager.
- Managers create, assign, edit, and delete their own tasks and review task activity. Team members see only tasks assigned to them and can update their status.
- Task status options: Todo, In progress, Completed. Task creation, assignment, edits, and status changes are stored in a separate activity collection.
- Search, status filters, task summaries, responsive layout, light/dark theme, form validation, and loading, empty, and error states.
- API-wide rate limiting and server-side authorization checks.

Advanced requirements, sprint planning, QA/test cases, bug tracking, charts, and real-time updates are not part of this MVP.

## Local setup

Prerequisites: Node.js 20+ and Docker Desktop (or a MongoDB 7 instance).

In Windows PowerShell, use `npm.cmd` for the commands below if script execution policy blocks `npm.ps1`.

1. Copy `server/.env.example` to `server/.env`. Replace `JWT_SECRET` with a long random value. The included manager invite code is for local development only.
2. Start MongoDB: `docker compose up -d mongo`.
3. Install dependencies from the project root: `npm.cmd install`, `npm.cmd install --prefix client`, and `npm.cmd install --prefix server`.
4. Load the sample users and tasks: `npm.cmd run seed`.
5. Start the API and frontend: `npm.cmd run dev`.
6. Open [http://localhost:5173](http://localhost:5173). The API health check is at [http://localhost:4000/api/health](http://localhost:4000/api/health).

The frontend reads `VITE_API_URL` from `client/.env` if the API is not at `http://localhost:4000/api`. The API reads `server/.env`. For non-local environments, use a unique JWT secret, a private database, HTTPS, and a production-only manager invite process.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Manager | `manager@demo.com` | `Manager123!` |
| Team member | `alex@demo.com` | `User12345!` |

The seed command is safe to rerun; it updates these demo accounts and only creates sample tasks if the manager has none.

## MVP walkthrough

1. Sign in as `manager@demo.com` and choose **New task**. Add a title, assign it to Alex, and optionally set a due date.
2. Sign out from the profile menu. Sign in as `alex@demo.com`; the task appears in **Assigned to me**.
3. Change the task status to **In progress**, then **Completed**. Each status change is recorded with the acting user and time.
4. Sign back in as the manager. The manager task list shows the latest status, and **Recent activity** shows the status history.

## API

All endpoints are prefixed with `/api`. Authenticated requests send `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Health check |
| `POST` | `/auth/register` | Public | Register a member, or a manager with `managerCode` |
| `POST` | `/auth/login` | Public | Create a JWT session |
| `GET` | `/auth/me` | Signed in | Read the current account |
| `GET` | `/users` | Manager | List assignable teammates |
| `GET` | `/tasks` | Signed in | Managers see tasks they created; members see tasks assigned to them |
| `POST` | `/tasks` | Manager | Create and assign a task |
| `PATCH` | `/tasks/:id` | Manager | Edit a task the manager created |
| `DELETE` | `/tasks/:id` | Manager | Delete a task the manager created |
| `PATCH` | `/tasks/:id/status` | Assigned member | Update the status of an assigned task |
| `GET` | `/activity` | Manager | Read activity for the manager's tasks |

Request bodies are JSON. Task creation accepts `title`, `description`, `assignee` (user ID), and optional `dueDate` (ISO date). Status updates accept `{ "status": "In progress" }`. Registration accepts `name`, `email`, `password`, and optional `role`; manager registration also needs `managerCode`.

## Data models

- `User`: name, unique email, bcrypt password hash, role (`manager` or `user`), timestamps.
- `Task`: title, description, assignee and creator references, status, due date, timestamps.
- `Activity`: task and actor references, action (`created`, `assigned`, `updated`, `status`), detail, timestamps.

Mongoose creates collections and indexes from the schemas in `server/src/models.js` on startup; no manual migration is required for this MVP.

## Project layout

```text
client/       React application, Tailwind configuration, and Vite
server/src/   Express API, auth middleware, Mongoose models, and demo seed
docker-compose.yml
```