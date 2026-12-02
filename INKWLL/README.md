# ✒ InkWell — Markdown Study Notes & AI Practice Quizzes

InkWell is a full-stack study workspace where students write structured **GitHub-Flavored Markdown** notes, organize topics by **tags**, and generate instant **3-question multiple-choice quizzes** powered by the **Google Gemini API**.

---

## Problem Statement

Passive re-reading is one of the least effective ways to retain course material, yet building flashcards or practice questions manually after taking notes adds friction. **InkWell** closes that gap: write your notes once in clean Markdown, then click **Generate Quiz** to immediately test active recall on what you just studied.

---

## Features

- **JWT Authentication (`bcryptjs` + `hono/jwt`)** — Secure signup, login, session persistence, and automatic redirect on `401 Unauthorized`.
- **Markdown Editor & Live Preview** — Formatting toolbar (`H2`, `Bold`, `Italic`, `Code`, `List`, `Quote`) with `Write`, `Split`, and `Preview` modes supporting GFM tables, task lists, and fenced code blocks.
- **Tags & Tag Filtering** — Attach up to 12 normalized tags per topic and filter your notebook by tag or full-text search with pagination.
- **AI Quiz Generation (Gemini API)** — Backend-only calls to Google Gemini with 4,000-character cost control, code-fence stripping, `zod` schema validation, automatic retry on malformed output, and MongoDB quiz caching (plus one-click regeneration).
- **Interactive Quiz Card** — Answer 3 multiple-choice questions, check your score with color-coded feedback, or retake anytime.
- **Responsive Light & Dark Mode** — Custom mobile-first Plain CSS stylesheet with warm parchment light theme and slate-ink dark theme.
- **Hardened API Security** — Strict `{ _id, user: userId }` ownership checks on every topic query, Zod input validation, CORS origin allowlisting, and rate limiting on `/api/auth/*` and `/api/topics/:id/quiz`.

---

## Architecture & Tech Stack

```text
React (Vite) ──HTTPS/JSON──► Hono API (Node.js) ──► MongoDB Atlas (Mongoose)
                                    │
                                    └──► Google Gemini API (Quiz Generation)
```

| Layer | Technologies |
|---|---|
| **Frontend (`client/`)** | React 18, Vite 5, React Router v6, Axios, `react-markdown`, `remark-gfm`, Custom Responsive Plain CSS |
| **Backend (`server/`)** | Hono (`@hono/node-server`), Mongoose 8, `bcryptjs`, `hono/jwt`, `zod`, `dotenv` |
| **AI Provider** | Google Gemini REST API (`gemini-2.5-flash` by default, server-side only) |
| **Recommended Hosting** | Frontend on **Vercel** or **Netlify**; Backend on **Render** or **Railway** (Node runtime for Mongoose) |

---

## Folder Structure

```text
INKWLL/
├── client/
│   ├── src/
│   │   ├── api/            # Axios instance + auth/topic API modules
│   │   ├── components/     # Navbar, ProtectedRoute, TopicCard, TopicForm, QuizPanel, Toast
│   │   ├── context/        # AuthContext, ThemeContext
│   │   ├── pages/          # Login, Signup, Dashboard, TopicEditor, TopicView
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css       # Mobile-first Plain CSS design system (Light & Dark)
│   ├── .env.example
│   └── vite.config.js
└── server/
    ├── src/
    │   ├── config/db.js    # MongoDB Atlas connection helper
    │   ├── middleware/     # auth.js (JWT verification), rateLimit.js
    │   ├── models/         # User.js, Topic.js
    │   ├── routes/         # auth.js, topics.js, quiz.js
    │   ├── services/       # ai.js (Gemini prompt + fence stripping + Zod + retry)
    │   ├── app.js          # Hono app, CORS, routes, global error handler
    │   └── index.js        # Node server entrypoint
    ├── tests/
    │   └── api.test.js     # Automated security, CRUD, ownership & AI tests
    └── .env.example
```

---

## Local Setup Instructions

### Prerequisites
- **Node.js** `v18+` (tested on Node `v24`)
- A **MongoDB Atlas** cluster connection string
- A free **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/)

### 1. Clone & Install Dependencies

```bash
git clone <your-repo-url>
cd INKWLL

npm install --prefix server
npm install --prefix client
```

### 2. Configure Environment Variables

Create `server/.env` from `server/.env.example`:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/inkwell?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_64_char_secret_string_for_jwt_signing
AI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
CLIENT_ORIGIN=http://localhost:5173
```

Create `client/.env` from `client/.env.example`:

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Run in Development

Open two terminals from the project root:

```bash
# Terminal 1 — Start Hono API on http://localhost:5000
npm run dev --prefix server

# Terminal 2 — Start Vite React client on http://localhost:5173
npm run dev --prefix client
```

### 4. Run Automated Tests & Production Build

```bash
npm test --prefix server
npm run build --prefix client
```

---

## Environment Variables Reference

| Location | Variable | Required | Description |
|---|---|---|---|
| `server/.env` | `MONGO_URI` | Yes | MongoDB Atlas connection URI |
| `server/.env` | `JWT_SECRET` | Yes | Long random secret string for signing 7-day HS256 JWTs |
| `server/.env` | `AI_API_KEY` | Yes | Google Gemini API key (kept strictly on the backend) |
| `server/.env` | `GEMINI_MODEL` | No | Gemini model name (defaults to `gemini-2.5-flash`) |
| `server/.env` | `PORT` | No | Server port (defaults to `5000`) |
| `server/.env` | `CLIENT_ORIGIN` | No | Allowed CORS frontend origin(s), comma-separated (defaults to `http://localhost:5173`) |
| `client/.env` | `VITE_API_URL` | No | Backend API base URL (defaults to `/api` in dev proxy, set to `https://<your-api>/api` in prod) |

---

## API Reference

| Method | Endpoint | Auth | Rate Limited | Purpose |
|---|---|---|---|---|
| `GET` | `/api/health` | No | No | Service health check |
| `POST` | `/api/auth/signup` | No | Yes (20 / 15m) | Register user (`name`, `email`, `password`) and return JWT |
| `POST` | `/api/auth/login` | No | Yes (20 / 15m) | Verify credentials and return 7-day JWT |
| `GET` | `/api/auth/me` | Bearer JWT | No | Fetch current authenticated user profile |
| `GET` | `/api/topics` | Bearer JWT | No | List user's topics (`?search=`, `?tag=`, `?page=`, `?limit=`) |
| `POST` | `/api/topics` | Bearer JWT | No | Create new study topic (`title`, `content`, `tags`) |
| `GET` | `/api/topics/:id` | Bearer JWT | No | Read one topic owned by the current user |
| `PUT` | `/api/topics/:id` | Bearer JWT | No | Update a topic owned by the current user |
| `DELETE` | `/api/topics/:id` | Bearer JWT | No | Delete a topic owned by the current user |
| `POST` | `/api/topics/:id/quiz` | Bearer JWT | Yes (12 / 15m) | Return cached 3-question quiz or generate via Gemini (`{ "regenerate": true }` forces fresh questions) |

---

## Deployment Guide

1. **Deploy API (`server/`) to Render or Railway**:
   - Set **Root Directory** to `server`.
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - Add `MONGO_URI`, `JWT_SECRET`, `AI_API_KEY`, `GEMINI_MODEL`, and `CLIENT_ORIGIN` (your Vercel URL, e.g. `https://inkwell-study.vercel.app`).
2. **Deploy Frontend (`client/`) to Vercel or Netlify**:
   - Set **Root Directory** to `client`.
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - Add `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
   - For SPA client-side routing on Vercel, create `client/vercel.json` if needed (included in `client/vercel.json`).
