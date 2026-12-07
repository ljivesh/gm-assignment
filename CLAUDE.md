# General Machines assignment

This folder is for the General Machines "Founding Team Engineer, Generalist" assignment. The session transcripts from here are shared with General Machines as part of the submission.

## Starting the clock
- The `general-machines` MCP server is in `.mcp.json`. Call `get_assignment` with no arguments first; it starts nothing.
- Before calling `start_assignment`, show Jivesh this warning word for word and wait for an explicit yes:
  "The 48-hour clock runs on our server and starts the moment you start. It cannot be paused, reset or restarted. Are you sure you want to start now?"
- Name: Jivesh Lakhani. Email: ljivesh@gmail.com.
- Save the access key it returns to `.secrets/access-key` (gitignored). Never commit it or put it in the repo or write-up.
- Call `time_left` every few hours and always before submitting.

## Building
- Starter: Vite + React + TypeScript with three.js (`@react-three/fiber`, `@react-three/drei`). Replace the placeholder scene in `src/App.tsx`; change the stack if the brief needs something else.
- They answer no questions. Make the call, then log it with a time in the decisions table in `WRITEUP.md`.
- Free model options: Gemini API (`GEMINI_API_KEY` is set), Hugging Face (token cached; Inference Providers or public Spaces through `gradio_client`), and in-browser OpenCV.js / transformers.js. There's no local GPU.

## Deploying
- Repo: https://github.com/ljivesh/gm-assignment (public). A push to `main` auto-deploys through Dokploy to https://gm.menma.me (the `Dockerfile` builds the app and serves it with nginx).
- Check it's live with `python3 ~/.claude/skills/dokploy/scripts/dokploy.py wait https://gm.menma.me/`.
- `WRITEUP.md` is rendered at build time to https://gm.menma.me/writeup (`npm run writeup` previews it locally).

## Submitting (`submit_application`)
- Re-map the `WRITEUP.md` headings to the seven parts in section 5 of the brief before submitting.
- Fields: full_name, email, access_key, phone, current_city, bangalore_hybrid ("Yes"), linkedin_url (https://linkedin.com/in/jivesh-lakhani), github_url (https://github.com/ljivesh), doc_url (https://gm.menma.me/writeup), live_url (https://gm.menma.me), repo_url, resume_url (https://menma.me/resume).
- Ask Jivesh for phone and current city at submit time. Don't write them into any file.
- The server opens doc_url, live_url and repo_url and rejects private or missing links, so curl each one first.
- The write-up must be Jivesh's own. Only state experience that's on his résumé.
