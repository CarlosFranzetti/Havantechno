---
name: publish-pages
description: Rebuild, test and republish the five instrument pages (HVT-303, HVT-D, HVT-106, HVT-808, HVT-909) as artifacts. Use when the engine, panels or solo pages changed and the owner's published pages should follow.
disable-model-invocation: true
---

# Rebuild and republish the instrument pages

The pages live in `app/solo/` and are published from bundles built by `tools/solo-bundle.js` into `tools/out/bundles/<name>/` (git-ignored). Addresses of the published pages are in `memory.md` ("Published pages"): always republish to the same address.

1. Build and test each page (desktop and phone size; it must print `all 1 ok` and exit 0):
   `node tools/solo-bundle.js app/solo/<name>.html --test --note "Build of <date>. Nobody has compared this instrument with a real unit yet."` for `303`, `d`, `106`, `808`.
2. The 909 carries the Rob Roy sample set and, only while the owner's ROM images are in `local/roms/tr909/`, those images inside a script (the hosting serves no file with a chip-image extension):
   `node tools/solo-bundle.js app/solo/909.html --test --note "<the same note> Drums play a 1995 sample set; hats and cymbals play from ROM images you supplied. Sharing this page shares those files." --asset-dir assets/tr909-robroy=app/assets/tr909-robroy --rom-dir <a folder holding only the three sample ROM images> --write-file 'assets/manifest.json={"tr909-rom":false,"tr909-robroy":true}'`
   Copy the three sample chips (`hn61256p__c42.ic62`, `__c43.ic69`, `__c44.ic54`) from `local/roms/tr909/` to a scratch folder for `--rom-dir`; never copy them into a tracked path.
3. Publish each bundle with the Artifact tool: `file_path` the bundle's `<name>.html`, `root` the bundle folder, `files` every path listed in the bundle's `files.json`, `url` the page's existing address.
4. Record it in the coordinator's log (what was rebuilt, versions, what was and was not checked) and tell the owner that sharing the 909 page shares the samples and the images.

Nobody has listened to these pages and none has been compared with a real unit: say so whenever they are presented.
