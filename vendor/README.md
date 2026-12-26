# vendor/firebase.js

Firebase JS SDK 12.19.0 (app, auth, firestore/lite), bundled once with esbuild so the site keeps "no build step".
Loaded only when accounts are used. To rebuild: see `tools/build-firebase.md`.

# vendor/gsap.min.js, vendor/ScrollTrigger.min.js

GSAP 3.15.1 and its ScrollTrigger plugin, copied unchanged from the `gsap` npm package (only the source-map comment removed).
Free to use, including on commercial sites, under GreenSock's standard licence: https://gsap.com/standard-license
Loaded by `js/motion.js` after the first screen and the lessons are ready, so motion never slows the start.
To update: `npm pack gsap`, copy the two files from `package/dist/`, and bump the site version.
