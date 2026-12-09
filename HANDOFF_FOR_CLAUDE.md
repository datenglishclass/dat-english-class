# DAT's English Class — Project Handoff Summary

## Overview
Full-stack IELTS Teacher & Student platform built with **Next.js 15 (App Router)**, **React 19**, **Tailwind CSS v4**, **TypeScript**, and **Three.js**.

- **GitHub Repo:** `https://github.com/datenglishclass/dat-english-class` (branch `main`)
- **Demo Accounts (password `demo1234`):**
  - Teacher: `teacher@datenglish.vn` (Thầy Đạt)
  - Students: `linh@student.vn`, `minh@student.vn`, `an@student.vn`, `phuong@student.vn`, `khoa@student.vn`, `ngoc@student.vn`

## Architecture
- **Dual-Mode Async Database (`src/lib/db.ts`):**
  - When `DATABASE_URL` is set → **Supabase PostgreSQL (`pg`)** with auto `?` → `$1, $2` parameter conversion and automatic schema creation (`ensureDbReady()`) + auto-seeding (`src/lib/seed.ts`).
  - When `DATABASE_URL` is unset → local **Node 22 `node:sqlite`** (`./data/dat-english-class.db`).
  - Reference SQL schema: `supabase/schema.sql`.
- **Dual-Mode Private File Storage (`src/lib/storage.ts`):**
  - When `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set → **Supabase Storage** private bucket `private-files` (auto-created).
  - Otherwise → local `./storage/private/`.
  - Served securely via `GET /api/files/[id]` with strict owner-student / class-teacher 403 RBAC and HTTP Range streaming (`206 Partial Content`) for Speaking audio timestamp seeking (`0:42`) + `.docx` Word feedback downloads.

## Key Features & Routes
- `/` — Interactive 60fps canvas meadow (`StorybookWorldCanvas.tsx`), 3D Three.js book mascots (`Mascot3DScene.tsx`, supports plug-and-play Adobe Mixamo `.glb` via `public/models/mixamo-config.json`), 4 personalized live floating notification cards (`src/lib/home-notifications.ts`), and animated Teacher Promo Poster showcase (`PromoShowcaseSection.tsx`, `public/images/dat-promo.jpg`, `public/images/dat-logo.png`).
- `/login` — Login / Student registration with class invite code (`DAT-65T35`, `DAT-70T24`).
- **Teacher:** `/teacher/classes`, `/teacher/classes/[id]` (Week/Lesson curriculum tracking), `/teacher/classes/[id]/assignments/new` (Google Classroom-style composer with per-student Google Docs copy), `/teacher/homework` (clickable `WEEK` tracker), `/teacher/grading/[id]` (Speaking audio anchor + Writing `.docx` feedback upload), `/teacher/curriculums`, `/teacher/leaderboard`.
- **Student:** `/student` (Assignments grouped by clickable `WEEK`), `/student/feedback` (dedicated Sent Feedback & `.docx` download page), `/student/assignments/[id]`, `/student/streak` (playful 3 / 7 / 21 / 30-day streak tracker, badges & leaderboard).
- **Health Check:** `GET /api/health` returns `dbMode`, `dbConnected`, `dbError`, and `storageMode`.

## Deployment Target (Vercel + Supabase Free)
Set 4 environment variables on Vercel:
1. `DATABASE_URL` — Supabase **Transaction/Session Pooler** URI (`postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres`)
2. `SUPABASE_URL` — `https://<ref>.supabase.co`
3. `SUPABASE_SERVICE_ROLE_KEY` — Supabase **Secret key** (`sb_secret_...` or legacy `service_role` key; NOT `publishable`/`anon`)
4. `SESSION_SECRET` — random 32+ char string

## Local Run
```bash
npm install
npm run dev
# or production:
npm run build && npm run start
```
