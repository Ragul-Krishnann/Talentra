# Spotlight and Cards setup

Check out feature/spotlight and use the normal Talentra setup in README.md. Keep your existing backend/.env and restored database. Confirm the database name before proceeding. Back up the database first.

From backend, with the project's virtual environment activated, run once:

    python -m flask --app app install-spotlight

This explicit migration requires CREATE privileges. It adds spotlight_project, spotlight_follow, spotlight_save and spotlight_draft referencing app_user. No job, candidate or employer data is seeded or replaced. The script can be rerun on the same schema. Restart Flask and Vite.

## Verify

1. Sign in as an existing candidate or employer and open /spotlight. Publish an MP4 or WebM. Check My projects. Projects are opt-in and visible to every signed-in account. No existing profile is automatically published.
2. Sign in as another member. Search for the creator, follow them and save the project. Verify Following and Saved after refreshing. Hire and Collaborate are private drafts, not deliveries. Only owners can remove their own projects.
3. Use Find jobs or Recruiter → Candidates to filter existing results. Choose Cards, use the arrow keys or drag handle, and try Undo. Return with browser Back to restore the queue for that history entry in the same signed-in tab. Decisions are personal review aids. Use the existing detail pages for formal application or outreach.

## Scope

This is a prototype. Video bytes are kept in PostgreSQL with a 50 MiB limit and loaded into memory per playback request. The browser checks duration; the API checks size and container signatures only. Use media validation, moderation, object storage and appropriate privacy policies before a public rollout. There is no automatic upload of browser-local projects. No demo dataset is required.
