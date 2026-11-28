# Show Me

Ask how to do anything on any website, and an arrow flies to the next button and tells you what it does.

Type or hold Control and Option and say what you want, like "renew my car registration" or "where do I track a package". A small buddy flies across the page to the right button, a ring lights it up, and one plain sentence says what clicking it will do. Ask a question instead, like "what is a payment", and it answers out loud and points at the part of the page it is talking about.

It is built for people who get lost on websites: parents and grandparents, people filling out government forms in a second language, and anyone renewing something once a year.

Live practice site: https://show-me-hybrid.web.app

## How the hybrid split works

Every request goes through Firebase AI Logic (`firebase/ai`). Gemini Nano runs on the laptop through Chrome's built-in Prompt API. Gemini runs in the cloud when the device can't, or when the job needs the web.

| Job | Where it runs | Why |
|---|---|---|
| Pick the next button on each screen | On device first (`PREFER_ON_DEVICE`) | Private and free per step. The page never leaves the laptop. |
| Check each step | Cloud (`gemini-3.5-flash-lite`) | A second opinion. It agrees, reroutes to a better button, or says the task is done. |
| Unsure or mismatched picks | Cloud | When Nano is unsure, or its label does not match the list, the cloud decides. The badge says so. |
| Plan a task from official instructions | Cloud (`gemini-3.8-flash` with Google Search grounding) | Grounding only exists in the cloud. |
| Answer a question and point | On device first, cloud when nothing on the page fits | Short answers stay local. |
| Turn speech into text | On device (Nano audio), cloud on failure | |

Each bubble shows a badge, "Answered on this laptop" or "Picked in the cloud", so you can always see which model made the call.

Before anything goes to the cloud, the page is reduced to a numbered list of buttons and fields, with personal data removed by `src/core/redact.ts`. No screenshots are sent.

## Firebase products

- **AI Logic** for every model call, on device and in the cloud.
- **App Check** with reCAPTCHA Enterprise protects the AI and database calls.
- **Firestore and anonymous Auth** carry the family relay. When you are stuck, one tap sends a redacted snapshot of the step. A family member opens the link on their phone, taps the right button, and the arrow on your screen flies there. Relays expire after 30 minutes. The rules in `firestore.rules` let only someone with the link read a relay, let it be answered once, and let only its owner delete it.
- **Hosting** serves the practice site and the family page.

## Works on any site

Show Me reads the page's buttons and fields as they are, so it does not need a list of supported sites. It opens closed menus to point at items inside them, reads buttons inside web components, and skips anything covered or off the page.

The test in `e2e/` loads the real extension in Chrome and runs 30 requests written before any fixes, on 21 public sites (DMV, IRS, USPS, Wikipedia, GitHub, MDN, NASA and others). The pass bar, also set before the fixes, was 85% on at least 15 sites. The last full run passed 26 of 30 (86.7%) on 21 sites. Two of the misses were sites that blocked the test browser. Results with screenshots are written to `e2e/results.json` and `e2e/broad/`. A check in `e2e/no-site-hacks.mjs` fails the build if a site name shows up in the source.

## Run it

```bash
npm install
npm run build
npm test
```

Load the extension in Chrome: open `chrome://extensions`, turn on Developer mode, click Load unpacked and pick `dist/extension`. Open the side panel on any page.

On-device answers need Chrome 139 or later on desktop with Gemini Nano available. Without Nano, every step runs in the cloud and the badges say so.

The cloud calls need a Firebase project with AI Logic and App Check turned on. Put your web config in `src/config.ts`. For local testing, put an App Check debug token in `.env.local` as `APPCHECK_DEBUG_TOKEN`. That file is ignored by git and the token is never built into the hosted site.

## Built during the hackathon

Everything here was written from November 28, 2026 on, for #BuildHybridAI. The pointer motion follows the timing of open-source Clicky-style cursor overlays, rebuilt in original code. AI coding assistants wrote much of the code under my direction, and every claim above comes from a test run in this repo.

## License

Apache 2.0. See `LICENSE`.
