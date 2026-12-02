# Frontend

The dashboard signs in or registers through Django, loads the current user's tasks, and saves new tasks through the API. Tasks are stored in the configured Django database.

## Run locally

1. Follow the backend setup in the root README, including installing `requirements.txt`, configuring `.env`, creating the MySQL database, and running migrations.
2. Start Django from `docs/backend` with `python manage.py runserver`.
3. Serve this folder from `http://127.0.0.1:5500` (for example, `python -m http.server 5500` from `frontend`).
4. Open `http://127.0.0.1:5500` and create an account or sign in.

The browser uses `http://127.0.0.1:8000/api` by default. Change `API_BASE_URL` in `app.js` if Django is hosted elsewhere. Add the frontend's exact origin to `CORS_ALLOWED_ORIGINS` in the backend `.env` if you use a different local port or deploy the frontend. The browser keeps JWTs in session storage; task data is persisted by Django in MySQL.
