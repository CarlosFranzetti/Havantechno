# app/assets

- `brand/`: the Recut logo, mark and favicon, original artwork. `brand/README.md` says which file is for what, with colours, clear space and minimum sizes.
- `manifest.json`: says which optional sound sets this copy of the app carries (`tr909-rom`, `tr909-robroy`). `engine/assets.js` reads it and loads only the sets it lists. The tracked file says `tr909-rom` false and `tr909-robroy` true. A page or bundle that carries a set must carry a manifest that lists it.
- `tr909-robroy/`: Rob Roy Recordings' free TR-909 sample set (1995), 160 mono 16-bit 44.1 kHz WAV files and `TR909SET.TXT`, kept whole and unmodified as its text file asks. It is not under the repository's AGPL licence: free to copy, not to be changed, not to be distributed for profit. A commercial release must leave this folder out. It is listed in `THIRD_PARTY.md`.

ROM images and samples without a stated permission to redistribute do not go here or anywhere else in the repository. On a developer's machine they live in the git-ignored `local/` folder; in the app they are loaded from files the user supplies (the 909's ROM source checks each chip file by checksum). A set that would live in `tr909-rom/` is excluded from packaged builds by `electron-builder.config.js`.
