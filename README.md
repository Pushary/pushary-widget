# @pushary/widget

Show a customer's waiting approvals, with their pictures, inside your own product.

Your agent asks through Pushary. Your signed-in customer sees the question on your page, opens the pictures and taps Approve or Deny. The same question can be on their phone at the same time. The first answer wins.

You need the Pushary Partner plan. The widget is in a pilot: [ask us](mailto:business@pushary.com) to turn it on for your account.

## 1. Save your address

In Pushary, open Settings, then Webhooks, and add the address of the page that will show the widget, such as `https://app.example.com`. Other addresses cannot load it.

## 2. Create a session on your server

```ts
import { createPusharyServer } from '@pushary/server'

const pushary = createPusharyServer({ apiKey: process.env.PUSHARY_API_KEY! })

app.post('/pushary-session', requireSignIn, async (req, res) => {
  res.json(await pushary.widgets.createSession({ externalId: req.user.id }))
})
```

`externalId` is the id you use on your decisions. Take it from your own sign-in, never from the request body: whoever holds a session can answer for that customer. Needs `@pushary/server` 2.31.0 and a full-access key.

## 3. Show it

```ts
import { mountApprovals } from '@pushary/widget'

const approvals = mountApprovals(document.getElementById('approvals')!, {
  siteId: 'your-site-id',
  getSession: async () => {
    const response = await fetch('/pushary-session', { method: 'POST' })
    if (!response.ok) throw new Error('No widget session')
    return response.json()
  },
})
```

In React:

```tsx
import { PusharyApprovals } from '@pushary/widget/react'

<PusharyApprovals key={user.id} siteId="your-site-id" getSession={getSession} />
```

`siteId` is in the session your server creates. When someone signs out, call `approvals.destroy()`. In React, the `key` does it when the customer changes.

## Options

| Option | What it does |
|---|---|
| `theme` | `light`, `dark` or `auto`. The widget has no background of its own, so match your page. Default `light`. |
| `accent` | The colour of the main button, such as `#2a6b6b`. The text on it stays readable. |
| `radius` | Corner size, 0 to 20 pixels. |
| `locale` | `en`, `de`, `fr`, `nl`, `tr` or `ar`. Default: the browser's language. |
| `title` | The name a screen reader says for the frame. |
| `maxHeight` | Past this height the widget scrolls inside itself. |
| `onOpenCountChange` | How many waiting questions are loaded: up to 50 until the customer taps Show more. For a badge, show 50 as "50+". |
| `onAnswered` | The customer answered. Your webhook stays the source of truth. |
| `onError` | The frame did not load, or `getSession` failed. While a customer is signed out of your product, it is called again about every 30 seconds. |

If your page sends a Content-Security-Policy, allow `https://pushary.com` in `frame-src`.

## Good to know

- Pictures and videos are deleted 48 hours after upload. The widget says so where they were.
- A question that asks for Face ID can be denied in the widget and approved only in the Pushary phone app.
- If a customer answers only in the widget, leave out `requireReachable` on your decisions. It checks for a phone.

## Try it

`PUSHARY_API_KEY=... node node_modules/@pushary/widget/examples/server.mjs`. Save `http://127.0.0.1:4100` as an address first. With a sandbox key, ask with `sandboxOutcome: 'no_answer'`: the simulator answers every other question at once.

MIT
