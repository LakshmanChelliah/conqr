# Conqr

Tactical multiplayer strategy built with [Next.js](https://nextjs.org) and [PartyKit](https://www.partykit.io/). Play at [conqr.net](https://conqr.net).

## Requirements

* Node.js 20 or newer
* npm (or another compatible package manager)

## Setup

Install dependencies:

```bash
npm install
```

## Development

Run the Next.js app and PartyKit dev server together:

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

Useful scripts:

* `npm run dev` runs Next.js and PartyKit via [concurrently](https://www.npmjs.com/package/concurrently)
* `npm run dev:next` runs only Next.js
* `npm run dev:party` runs only PartyKit

## Production build

```bash
npm run build
npm start
```

## Learn more

* [Next.js documentation](https://nextjs.org/docs)
* [Next.js learn course](https://nextjs.org/learn)
* [Next.js on GitHub](https://github.com/vercel/next.js)

## Deploy

Deploying on [Vercel](https://vercel.com) works well for the Next.js frontend. See the [Next.js deployment guide](https://nextjs.org/docs/app/building-your-application/deploying) for details.

**Realtime (required for bots / lobby):** after PartyKit server changes, redeploy the worker separately:

```bash
npx partykit login
npm run deploy:party
```

The production host is `conqr-party.lakshmanchelliah.partykit.dev` (set as `NEXT_PUBLIC_PARTYKIT_HOST` in Vercel).
