# Catchall

**Catch everything. Do three things.**

Catchall is a bright, bold task board for the creative ADHD mind, built for people who capture a lot and finish best with a short list.
Dump every idea and task into the quick-add box, sort them into colorful lanes, and pull at most **three tasks into Today**.
Nothing nags: due dates read plainly ("Was due Dec 3", never "overdue"), and stale tasks rest in Someday instead of piling up.

**Try it without signing up:** visitors get their own private guest board with sample cards (image upload is off for guests). Existing accounts sign in with an emailed link. Every board is private to its own account.

## Features

- **Quick capture.** One box, Enter to save, or tap the microphone and say it (in browsers with speech recognition; the browser may send audio to its maker's speech service). Mark it a task or a parked idea, and remember your last lane.
- **Today holds three.** A full Today offers a swap instead of an error.
- **Lanes.** One color per project, with Up next and Idea parking lot columns. Collapse, filter, reorder, and add straight into a lane.
- **"What should I do?"** Answer how your energy is, and it picks a task, favoring anything due soon.
- **Someday.** Tasks untouched in Up next for 14 days rest here, with an Undo, and are never deleted.
- **Done this week,** with a one-click "not done" and an earlier-history view.
- **Undo** for moves, deletes and the Someday sweep. Drag and drop, plus a **Move to…** menu on every card for touch and keyboard (it can also move a card up or down its list). Keyboard shortcuts: press `?` for the list; the single-key ones can be turned off.
- **Images** on cards, stored privately and shown through short-lived links.
- **Light, dark and auto themes.**

## Tech

React 19, TypeScript, Vite, and Supabase (Postgres, Auth, Storage and Realtime). No UI framework; styling is plain CSS driven by design tokens in `src/styles/tokens.css`. Fonts are bundled with the app, so there are no third-party requests.

## Getting started

You need Node 20 or newer and a Supabase project.

```bash
npm install
cp .env.example .env.local   # then fill in the two Supabase values
npm run dev
```

| Variable | What it is |
|---|---|
| `VITE_SUPABASE_URL` | Your project URL, `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The project's **publishable** key (safe in the browser; data is protected by Row Level Security). Never use a secret or service-role key here. |
| `VITE_SITE_URL` | Optional. The deployed site's address, which adds the canonical link and social-preview tags to the build. |

`.env.local` is git-ignored. Do not commit real keys.

### Database

Two tables, `cards` and `projects` (lanes), plus a private `card-images` storage bucket. The migrations in
[`supabase/migrations`](supabase/migrations) add manual card ordering and lock everything down:

- every row has a `user_id`, and **Row Level Security** lets a signed-in user read and write only their own rows,
- lanes and cards can only reference the owner's own data,
- anonymous visitors have no access to tables or images,
- images live under `<user id>/<uuid>.jpg` and are served through signed URLs.

Create your own account in the Supabase dashboard (Authentication → Users). For the guest demo, turn on
"Allow new users to sign up" and "Allow anonymous sign-ins" (Authentication → Sign In / Providers). Add your site's address under
Authentication → URL Configuration → Redirect URLs so the sign-in link can return to it.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build for production into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Lint with Oxlint |
| `npm test` | Run the test suite once (Vitest and React Testing Library). It uses an in-memory fake of Supabase, so it never touches a real database. |
| `npm run test:watch` | Re-run tests as you edit |

## Deploying

Catchall is set up for **Vercel** with automatic deploys from GitHub: every push to `main` deploys to production, and every
other branch or pull request gets its own preview URL.

- **Tests gate every deploy.** `vercel.json` sets the build command to `npm test && npm run build`, so the unit, regression and
  accessibility tests run inside each Vercel build. If one fails, that deployment fails and the previous version stays live.
- **GitHub Actions** (`.github/workflows/ci.yml`) runs lint, tests and the build on every push and pull request, so you see
  a red or green check on the commit or PR.
- **Environment variables** (Vercel project settings): `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (the same two values
  as in `.env.local`), plus optionally `VITE_SITE_URL` (the production address) for the canonical link and share image.
- **Sign-in link:** add your Vercel address under Supabase → Authentication → URL Configuration → Redirect URLs, or the emailed
  sign-in link can't return to the deployed site.
- **Headers:** `vercel.json` also sends security headers, long-lived caching for hashed assets, and `X-Robots-Tag: noindex`
  (the app is private).

## Accessibility

Catchall aims for **WCAG 2.2 level AA**. It is checked automatically, and the checks run in CI:

- **axe-core scans** (`src/regression/axe.test.tsx`) of the sign-in page, a fully populated board and every dialog.
- **Colour contrast** is verified from the real design tokens in both themes (`src/regression/accessibility.test.ts`), because jsdom can't measure it.
- **Lint rules** from `jsx-a11y` fail the build on missing alt text, unlabeled controls, click-only elements and similar.
- Behaviour tests cover focus handling, shortcuts, announcements and keyboard alternatives to dragging.

Automated tools find roughly a third of accessibility problems, so please also check by hand: use the app with the keyboard only,
try it with a screen reader (VoiceOver on macOS: Cmd+F5), zoom to 200% and 400%, and turn on "reduce motion".
Press `?` in the app for the keyboard shortcuts, and use the **Shortcuts** dialog to turn the single-key ones off.

## Privacy and search engines

Boards are private by design. Its page asks search engines not to index it (`noindex`), and `robots.txt` asks
common AI crawlers to stay out.

## License

[MIT](LICENSE)
