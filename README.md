# PhysioLearn AI

A free study website for physiotherapy students: their own textbooks, an AI teacher they can talk to in English, Gujarati and Hindi, exam answers, rehab phases, practice, revision, courses, quizzes and a medical dictionary. Every registered person gets every learning feature. Only the admin page is private to the owner.

It runs on Cloudflare's free plan and uses free AI. No keys are in this code.

## Put it online

You need a free Cloudflare account and a free Google Gemini key. Neither needs a card for the setup below. Stay on Cloudflare's Free plan and do not turn on billing for the Google key: then neither can charge you.

1. Get the key: open https://aistudio.google.com/apikey, sign in with Google and press **Create API key**.
2. Open `https://deploy.workers.cloudflare.com/?url=` followed by this repository's address. The repository must be public.
3. Fill in the two secrets when asked:
   - `ADMIN_CODE`: a long secret you make up (12 characters or more).
   - `GEMINI_API_KEY`: the key from step 1.
4. Press Deploy. Cloudflare creates the database and file storage and gives you a permanent link ending in `workers.dev`.
5. Open the link at once and create the first account with your `ADMIN_CODE`. That account is the admin. Then share the link.

If a secret was missed: Cloudflare, this Worker, Settings, Variables and Secrets, add it as type **Secret**.

## What is free, and where it stops

Nothing here switches to a paid service by itself. When a free amount is used up, that part waits until it refills.

| Part | Free service | Limit |
| --- | --- | --- |
| Website and accounts | Cloudflare Workers and D1 | 100,000 requests a day, 500 MB of data |
| Files | Cloudflare KV | 1 GB in all, 1,000 uploads a day. 200 MB per person, 24 MB per stored piece (bigger PDFs are split automatically) |
| AI answers | Google Gemini free tier | Shared by everyone. Google sets the number and can change it. See yours in AI Studio under rate limits |
| AI when Gemini is full | Cloudflare Workers AI | 10,000 units a day, shared by everyone |
| Voice | The phone's own voice and speech recognition | No limit from this site |
| Speaking on browsers without speech recognition | Cloudflare Whisper | Uses the same 10,000 units |

The admin sets a fair share of AI requests per person per day. It is the same for the admin.

On the free tier, Google may use questions and answers to improve its products and people may review them. Do not type private or patient details. Google requires users of its API to be 18 or over, and does not allow the free tier to serve people in the EU, UK or Switzerland.

## Optional extras

Add these as Secrets or variables in the Worker. The site works without them.

- `YOUTUBE_API_KEY`: real YouTube videos inside the app. Free, 100 new searches a day. In console.cloud.google.com, enable **YouTube Data API v3** and create an API key.
- `BREVO_API_KEY` and `MAIL_FROM`: emails password codes automatically (free account at brevo.com). Without them, requests appear in Admin and you send the code yourself. People who joined with a mobile number always get their code from the admin.
- `GEMINI_MODELS` and `CF_MODELS`: comma-separated model names, tried in order, for when a model is retired.
- More file space: connect an R2 bucket with the binding name `FILES` (10 GB free, but Cloudflare may ask for a card). Do this before people upload books, because files already stored are not moved.
- `ANTHROPIC_API_KEY`: allows **paid** AI (Claude). It stays off until the admin switches it on in Admin, Settings, where the cost is shown first.

Developed by A3
