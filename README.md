# Kajjikayalu · Valaparla

This is the local review copy. Running the preview does not publish it.

## Run locally

With Node.js 22.12+ and npm installed, run these commands in the project directory. On Windows PowerShell, use npm.cmd if script execution is disabled.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4183
```

Open [the preview](http://127.0.0.1:4183/) on that computer. For live editing, run `npm run dev`. Keep index.html, src, public and the two package files together. Opening index.html directly cannot run the Vite modules.

## Review the story

- Move the pointer across the sweet or drag it sideways. The arrow keys also turn it when focused.
- Scroll through the preparation, press, frying, lift and crack. Chapters jumps to each scene. Sound is opt-in.
- Open [the frying scene](http://127.0.0.1:4183/#fry) in a new tab to check direct entry. Try [the still version](http://127.0.0.1:4183/?motion=still) for reduced motion.
- [The final scene](http://127.0.0.1:4183/#order) uses an illustrative gift box. See [artwork notes](ARTWORK.md). The share button uses the existing production URL.
- Run `node test/hand-contact.mjs .2 0 100` to test sampled contacts in the preparation sequence.

## WhatsApp requests

The order panel uses ₹10 per piece with a minimum of one. It asks for the delivery town or PIN code. The form opens a draft addressed to the real business number +91 62815 11578. To test, close WhatsApp before sending. There is no server-side order storage or payment processing.

After the customer sends the draft, confirm availability, shipping or delivery charges, the final total, and how to pay in WhatsApp. The customer can also copy the request if the app does not open.

The form and contact link are in index.html, with the calculator and draft in src/order.js. If the price or number changes, update both files. Recipe specifics, allergens, shelf life, delivery coverage and timing need confirmation from the kitchen before adding claims about them.
