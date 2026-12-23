# Spotlight, Cards and Messages setup

Check out feature/spotlight-messaging and use the normal Talentra setup in README.md. Keep your existing backend/.env and restored database. Confirm the database name before proceeding. Back up the database first.

From backend, with the project's virtual environment activated, run the following even if you installed an earlier version:

    python -m flask --app app install-spotlight

This explicit migration requires CREATE privileges. It adds spotlight_project, spotlight_follow, spotlight_save spotlight_draft, spotlight_request, discovery_decision and talentra_direct_message referencing app_user. No job, candidate or employer data is seeded or replaced. The script can be rerun on the same schema. Restart Flask and Vite.

## Verify

1. Sign in as an existing candidate or employer and open /spotlight. Publish an MP4 or WebM. Check My projects. Projects are opt-in and visible to every signed-in account. No existing profile is automatically published.
2. Sign in as another member. Search for the creator, follow them and save the project. Verify Following and Saved after refreshing. Save a private draft or send a hiring or collaboration request. The recipient can accept or reject in Inbox. Check Sent from the other account. Only owners can remove their own projects.
3. Use Find jobs or Recruiter → Candidates to filter existing results. Choose Cards, use the arrow keys or drag handle, and try Undo. Signed-in choices are saved in PostgreSQL by account and card. Counts reflect the current page. Decisions are personal review aids. Use the existing detail pages for formal application or outreach.

4. Open Messages on each dashboard. Search active members by name or company. Accepting a request also surfaces the pair in both inboxes. Use Open chat to start a private conversation. New messages appear by polling every 2.5 seconds. Enter sends and Shift+Enter inserts a line break. Read receipts are updated on opening a thread.

## Scope

Messages are one-to-one text only. Multiple accepted requests between two people share one thread. General direct messages do not require an accepted request. Message text is stored in PostgreSQL without end-to-end encryption. Define retention, blocking and moderation policies before public deployment. Backups should protect private messages.

This is a prototype. Video bytes are kept in PostgreSQL with a 50 MiB limit and loaded into memory per playback request. The browser checks duration; the API checks size and container signatures only. Use media validation, moderation, object storage and appropriate privacy policies before a public rollout. There is no automatic upload of browser-local projects. No demo dataset is required.
