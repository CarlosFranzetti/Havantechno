# Plug-in hosting (AU, VST3, CLAP, LV2): a design for the owner to decide on

Written by V1, Plugins lead, Studio Crew, 10 December 2026, 03:00 EST (08:00 UTC). Nothing here is built. No code was changed. No plug-in was loaded and nothing was measured: every figure is arithmetic or an estimate, and says so.

## How each claim is tagged

| Tag | Meaning |
|---|---|
| READ | I fetched that page or file in this session. The fetch tool returns a short summary of the page, not the raw text, so quotes below are what that summary gave. |
| PRIOR | From the Pressing Crew's note `docs/research/2026-11-26-pressing-crew/transcripts/R1-plugin-hosting.md`, not re-read from the original page. |
| MEMORY | My recollection. Not verified. |
| NOT VERIFIED | I tried and could not reach a primary source, or only had a search summary. |

Hosts the network proxy refused in this session (I did not look for another route): `juce.com`, `www.electronjs.org`, `forums.steinberg.net`, `steinbergmedia.github.io`. Apple's developer pages answered with only their titles, so nothing from Apple's documentation is READ.

---

## 1. What is asked, and what a browser cannot do

**Asked.** The owner wrote: "the ab[ility] to incorporate au or vst depending on the platforms" (10 December), after "loading vst/au for instruments as well as for processing fx" (26 November). In plain words: play and process audio through the plug-ins the user already has installed, as instruments and as effects, using the format each operating system offers.

**What cannot be done in a browser at all.** A web page cannot load a native plug-in. An AU, VST3, CLAP or LV2 plug-in is a compiled library for one operating system and one processor family; a browser page has no way to load such a library, scan the plug-in folders on disk, or open a plug-in's own window (MEMORY; also stated in `RESEARCH.md`, which cites Gear Crew O2). So:

| Part | Web version (Vercel) | Desktop app (Electron) |
|---|---|---|
| Load an AU, VST3, CLAP or LV2 plug-in | No, never | Only with new native code (this design) |
| Scan installed plug-ins | No | Yes, by the native part |
| Plug-in editor windows | No | Yes, by the native part |
| Projects that name a plug-in | Open, show a placeholder, no sound from it | Full |
| Plug-ins written for the web (Web Audio Modules, MIT API, PRIOR) | Possible, no native code | Possible |
| Offline "bake" of a track through a plug-in | No | Yes |

Everything in sections 2 to 6 is therefore **desktop-only**. The web version keeps working without it (feature detection: "no plug-in host here").

---

## 2. The formats, platform by platform

### Summary table

| Format | Platforms | SDK licence (and where I read it) | AGPL-3.0-or-later distribution | Host must implement (short) | Instruments and effects |
|---|---|---|---|---|---|
| **VST3** | macOS, Windows, Linux | MIT, "Copyright (c) 2026, Steinberg Media Technologies GmbH". READ: `raw.githubusercontent.com/steinbergmedia/vst3sdk/master/README.md` ("VST 3 SDK is under MIT license"; "Licensing under GPLv3 and the Steinberg proprietary license is no longer available") and `.../master/LICENSE.txt`. The README is titled for version 3.8.x. | MIT code can be included in AGPL work (MEMORY; keep the notice and add a `THIRD_PARTY.md` row). The licence changed in the past (GPLv3 or proprietary before 3.8, PRIOR); the current text is MIT. The Steinberg portal licensing page could not be reached (host refused), so the date and wording of the change on Steinberg's own site are NOT VERIFIED. | Scan `.vst3` bundles; load the module; create component and controller; set up buses, sample rate and block size; call `process` on the audio thread with parameter changes and note events; open the editor view in a native window; save and restore state (MEMORY, interface-level; the public SDK README, READ, lists "helper classes implementing VST 3 Interfaces" and "samples of VST 3 Hosting"). | Both. |
| **Audio Units v2 and v3** | macOS only | The Apple "AudioUnitSDK" repository's `LICENSE.txt` is the Apache License 2.0 (READ: `raw.githubusercontent.com/apple/AudioUnitSDK/main/LICENSE.txt`; the copyright holder is not named in the file text). That SDK is for building audio units. Hosting uses Apple's system frameworks (MEMORY): the terms for those are NOT VERIFIED (Apple pages not readable here). | Apache-2.0 is generally treated as compatible with GPLv3 and so with AGPLv3 (MEMORY, not verified this session). Whether Apple's system-framework terms impose anything on a host: NOT VERIFIED. | Find components, instantiate (v2 `AudioComponent` API; v3 `AUAudioUnit`), set the stream format, call the render block, map the parameter tree, get and set the full state, deliver MIDI, show the view on the main thread (MEMORY; PRIOR). AUv3 plug-ins run as app extensions, out of process by design (MEMORY). | Both (instrument, effect, MIDI-controlled effect types; MEMORY). |
| **CLAP** | macOS, Windows, Linux | MIT, "Copyright (c) 2021 Alexandre BIQUE". READ: `raw.githubusercontent.com/free-audio/clap/main/LICENSE`. The README (READ) does not state a licence and has no official host or plug-in list; it points to a community list, "clapdb". | MIT: same as VST3. | Pure C headers. Load the entry point, use the plug-in factory, call `activate`, `start_processing`, `process`; use extensions for parameters, state, audio and note ports and the `gui` extension (the README, READ, lists `gui` among its fundamental extensions; whether a floating window mode exists is MEMORY, from PRIOR). | Both. |
| **LV2** | Linux mainly | ISC-style permission text, "Copyright 2006-2012 Steve Harris, David Robillard" and "2000-2002 Richard W.E. Furse, Paul Barton-Davis, Stefan Westerfeld". READ: `gitlab.com/lv2/lv2/-/raw/main/COPYING`. | Permissive; compatible (MEMORY). | Discover bundles from Turtle metadata (the `lilv` library does this; its licence is NOT VERIFIED), map ports (audio, control, atom for MIDI), URIDs, state and worker features; UI is a separate library per toolkit (MEMORY). | Both. |
| **VST2** | (old) | Out. See below. | Not offered. | n/a | n/a |

### VST2: why it is out

A web search summary (not opened pages: KVR news items and a Steinberg forum reply listed in the results; the Steinberg forum host is refused here) says Steinberg stopped distributing the VST2 SDK in December 2013, and from October 2018 no longer signs VST2 licence agreements for new developers. The same summary says forum posts disagree about the legal footing of an unlicensed VST2 host. I did not read any of those pages. **NOT VERIFIED: the owner or a lawyer should check Steinberg's current terms before anyone writes VST2 hosting.** JUCE's own example host builds with VST2 hosting off: `JUCE_PLUGINHOST_VST=0` (READ: `raw.githubusercontent.com/juce-framework/JUCE/master/extras/AudioPluginHost/CMakeLists.txt`). Recommendation: say "VST3" in the interface. Most maintained plug-ins ship VST3 today (MEMORY).

### What the "VST" name allows

READ (VST3 SDK README): use of the "VST" name or logo is optional; if used it must follow Steinberg's rules; prohibited are "Using 'VST' (or derivatives like 'VSTi') in company or product names" and applying the logo "to non-VST-compatible products". So: the app says "loads VST3 plug-ins" in a sentence; no module, file or product is named "... VST ...".

---

## 3. Architectures compared

Facts all four share: the app is Electron 45.0.0 with electron-builder 26.18.0 (READ, `app/package.json`). The page is cross-origin isolated (COOP and COEP headers set in `app/shell/main.js`, READ), the renderer runs with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` (READ). Device windows are separate child windows (READ). The UI talks only to `Host`; device ids are `track:<name>:<unit>`; parameter paths have at most three segments (READ, `app/CONTRACT.md`). Web Audio renders in 128-frame blocks: at 48 kHz that is 2.667 ms (arithmetic), at 44.1 kHz 2.902 ms.

A hard fact that shapes everything: a `SharedArrayBuffer` is shared inside one browser agent cluster. It is **not** shared with another operating-system process (MEMORY; PRIOR flagged the same). So a ring buffer between the AudioWorklet and a native process needs one extra hop (a renderer worker or the main process that bridges the ring to a pipe, socket or native shared memory). Not tested.

### The table

| | **(a) Native addon in main or utility process** | **(b) Separate host process (sidecar executable)** | **(c) Build on an existing host library** | **(d) No hosting: export stems and MIDI** |
|---|---|---|---|---|
| In one line | A `.node` library loads plug-ins inside an Electron process. | A small C++ program loads plug-ins; Electron talks to it. | A way to build (a) or (b) faster, not a third shape. Candidates below. | The user's own DAW hosts the plug-in; ReCut exports. |
| Effort (guess) | Medium to high: native build per Electron version, platform and CPU, plus editor windows. | High at the start (protocol, windows, CI), lowest risk over time. | Lower for the format work (JUCE does VST3, AU, LV2 hosting, READ), but adds a large dependency. | Lowest: mostly existing stem and MIDI export, plus a bake path. |
| Added latency (estimate) | One bridge hop plus the plug-in's own latency. | The same, plus a pipe or socket. | As (a) or (b). | None live. A recorded take adds nothing in the app. |
| Crash isolation | Poor to medium. A plug-in crash kills the process that hosts it; a utility process saves the main window only (Electron's `exit` event, READ, reports the end of a utility process). PRIOR: `@audio/host` says a crashed plug-in takes your process down. | Best: the app survives, shows "failed", restarts. | As (a) or (b). | Total: nothing runs in the app. |
| Licence | Depends on the addon: `nvst3-host` MIT (PRIOR), `@audio/host` MIT (PRIOR). | Own code AGPL; VST3 SDK MIT (READ); CLAP MIT (READ). | JUCE: AGPLv3 or a commercial licence (READ: JUCE `LICENSE.md` summary: "dual-licensed under the AGPLv3 and the commercial JUCE licence"; the JUCE 9 End User Licence Agreement could not be read). | No new licence. |
| Platform reach | Per-platform, per-arch native builds. macOS arm64 cannot load x86_64-only plug-ins in the same process (MEMORY). | Same, but a second x86_64 sidecar under Rosetta can be added later (MEMORY, not tested). | JUCE hosts VST3, AU, LV2 (READ, AudioPluginHost flags); CLAP needs extra code (MEMORY). | All platforms, including the web version. |
| What the owner's Mac needs | Xcode command line tools, Node headers for Electron, a signed addon for the hardened runtime. | Xcode command line tools and CMake to build; the shipped sidecar signed with the app's identity; plug-ins in `/Library/Audio/Plug-Ins/`. | As (b). | Nothing new on the Mac. |
| Best fit for "load my plug-in and hear it in the song" | Works, fragile | **Yes** | Yes, as the toolkit inside (b) | **No**: the plug-in is not in the ReCut session |

**Candidates for (c)**, each with the page read:

| Library | Licence | Page read | Note |
|---|---|---|---|
| JUCE (`AudioPluginHost` classes) | AGPLv3 or commercial (dual) | READ `juce-framework/JUCE` `LICENSE.md` (summary) and `README.md`; `extras/AudioPluginHost/CMakeLists.txt` | README lists "VST, VST3, AU, AUv3, AAX and LV2" for plug-ins and hosts. AU hosting is enabled by the `PLUGINHOST_AU` setting, VST3 and LV2 by `JUCE_PLUGINHOST_VST3=1` and `JUCE_PLUGINHOST_LV2=1`. The JUCE 9 EULA text and the price of a commercial licence: NOT VERIFIED. The README also tells automated assistants to say that a commercial JUCE licence may be required; I record that as the JUCE project's own statement, nothing more. |
| VST3 SDK hosting classes | MIT | READ (VST3 SDK and public SDK READMEs, summaries) | Public SDK README lists hosting helper classes and samples; file names NOT VERIFIED. Format work stays ours, AU not covered. |
| CLAP headers and `clap-host` | MIT | READ CLAP `LICENSE` and README (the README calls `clap-host` a "very simple host") | Small. CLAP only. |
| `nvst3-host`, `@audio/host`, Pedalboard, Carla, Element, Ardour, `clack`, `lilv` | MIT, MIT, GPLv3, GPLv2-or-later, unread, GPLv2 plus plug-in clarification, unread, unread | PRIOR, not re-read | Useful as references and test tools. None solves editor windows with Chromium Web Audio (PRIOR found none). |

### How each architecture treats the four design questions

**Editor windows**

| (a) | (b) | (c) | (d) |
|---|---|---|---|
| Hard: plug-in views want a native window handle and the main thread; Electron does not support embedding foreign views in page content (PRIOR, MEMORY). | The sidecar owns top-level native windows (`NSView`, `HWND`, X11 handle for VST3, PRIOR/MEMORY). Electron sends "open, raise, close" messages. The app already opens device windows as separate windows (READ). Remember bounds the way `window-state.json` does. | JUCE supplies window and editor classes (MEMORY). | The plug-in's window lives in the user's DAW. |

**Parameters and automation**

ReCut paths are dotted, at most three segments: `track.unit.param` (READ). Plug-in parameters have stable ids but unstable names (MEMORY), so the design: a plug-in insert is a unit like any other, `bass.fx1`, and each parameter is `bass.fx1.p<id>` with a 0 to 1 normalised range and the plug-in's display text as the label (VST3 parameters are normalised 0 to 1, MEMORY from PRIOR). Knobs in the generic panel and arrangement `set` and ramp lines already write dotted paths, so they reach the plug-in as timestamped parameter changes. For instrument plug-ins, step locks (`ev.locks`) become parameter changes at the note time. Edits made inside the plug-in's own window come back as events and use the existing "one undo step per gesture" rule (`host.hold`, READ). Identical for all four architectures except (d), where nothing maps.

**State in `<name>.recut.json`**

The document records, per plug-in: format, a stable plug-in id (VST3 class id, AU component triple, CLAP id), name, vendor, version, parameter values, and the plug-in's opaque state. Plug-in state is an opaque binary blob that is not portable across plug-in versions (PRIOR, quoting `@audio/host`'s README). Blobs go in files beside the project in the existing bundle (`Project.saveBundle`, READ), under a `plugins/` folder, with a hash, not as base64 in the JSON. A missing plug-in keeps its blob and shows a placeholder device. A project that uses a macOS AU cannot sound on Windows (MEMORY): documented, not solved. In (d) the document holds only the stems.

**Offline export through the plug-in**

The engine renders offline in an `OfflineAudioContext`, scheduled two bars ahead (READ, `app/CONTRACT.md`). A native plug-in cannot run inside that context. Design, same for (a), (b), (c), unmeasured:

1. **Instrument track:** the sidecar renders the note list (the song document already has it) to a WAV in its own offline mode; the export then plays that WAV through the track's strip as a buffer source. Locks and ramps become timestamped parameter changes.
2. **Effect insert:** render the track up to the insert into a buffer, run it through the plug-in offline, then play the result back with the chain after the insert. Needs two passes per plug-in track.
3. **Limits (said plainly):** no feedback or sidechain from other tracks into a plug-in; effects on send buses need the send rendered first; results vary with the plug-in's own randomness.
4. Lockstep inside the offline context is not an option I could verify (PRIOR; `Atomics.wait` in an audio worklet scope not verified), so I do not propose it.

For (d), the existing stem export (`host.exportAudio` with `what: 'stems'`, READ) and MIDI are the whole feature; "the plug-in's sound" comes back as a recorded audio track (`host.addAudioTrack`, READ).

---

## 4. Timing

All numbers below are **estimates** unless marked arithmetic. Nothing was measured.

- **Block time (arithmetic):** 128 frames = 2.667 ms at 48 kHz, 2.902 ms at 44.1 kHz.
- **Data rate (arithmetic):** stereo 32-bit float at 48 kHz = 48,000 x 2 x 4 = 384,000 bytes/s each way per plug-in. Not a bandwidth problem; jitter is.
- **Path for a live effect:** worklet writes a block to a ring; a worker or the main process picks it up and sends to the native host; the host processes; the block returns the same way into a second ring that the worklet reads. Each hop costs at least one 128-frame scheduling unit in the worst case. **Estimate:** a safe round trip of 2 to 4 blocks of buffer (about 5 to 11 ms at 48 kHz), plus the plug-in's own reported latency, plus the device latency Web Audio already has. I would start the prefetch at 2 blocks (5.3 ms, arithmetic) and let the user raise it. The real figure depends on the bridging hop, which is the first thing stage 2 must measure.
- **Compensation:** the plug-in reports its latency in samples (MEMORY for VST3 and CLAP, from PRIOR). The app delays every other path (parallel tracks, sends) by the same amount, the way it already delays the reference track by the master chain's measured latency (19.3 ms in Chromium, READ in `app/CONTRACT.md`). The bridging latency is added to the same figure. Plug-in delay shown in the UI so the owner can see it.
- **Instruments are easier than effects (design):** a sequenced note is known ahead of time (the scheduler looks ahead; READ in CLAUDE.md for the archived engine's 120 ms), so the host can be told to play it early and the returned audio arrives in time. Only a live keyboard played through a plug-in instrument pays the full round trip.
- **Underruns:** if a block does not come back in time, the policy (silence or repeat the last block) and a visible dropout counter must be decided at stage 2. A second audio clock in the sidecar would drift; the sidecar must run on the page's clock and open no device of its own (design, PRIOR).

---

## 5. Risks

### Code signing, notarisation, and loading other people's code (macOS)

What I could read: the repository's own files. `app/build/entitlements.mac.plist` already carries `com.apple.security.cs.allow-jit`, `com.apple.security.cs.allow-unsigned-executable-memory` and `com.apple.security.device.audio-input`, and a comment: "Plug-in hosting (a later version) will also need com.apple.security.cs.disable-library-validation." The build signs with a real identity only when repository secrets exist; otherwise macOS builds are ad-hoc signed without the hardened runtime (READ, `app/electron-builder.config.js`: `identity: hasCert ? undefined : '-'`, `hardenedRuntime: hasCert`). The workflow has never run on a real runner (READ: its header says "Untested on real runners when written").

What I could not verify: Apple's pages for Hardened Runtime, `com.apple.security.cs.disable-library-validation` and `com.apple.security.cs.allow-unsigned-executable-memory` came back with only their titles. The following is **MEMORY, NOT VERIFIED against Apple**:

- With the hardened runtime on, the process may load only libraries signed by Apple or by the same team, unless it carries `com.apple.security.cs.disable-library-validation`. A host that loads other makers' plug-ins therefore needs that entitlement.
- `com.apple.security.cs.allow-unsigned-executable-memory` is the exception some hosts and plug-ins need for generated code; the narrowest working set should be used.
- Notarisation requires every nested executable (so the sidecar) to be signed and hardened (MEMORY).
- An ad-hoc signed app without the hardened runtime is not under library validation (MEMORY; unverified, untested).
- A sidecar is a second executable inside the app: it needs its own entitlements, the same signing identity, and must be listed so electron-builder signs it. Electron's own `utilityProcess` has an option for loading unsigned libraries on macOS (`allowLoadingUnsignedLibraries`, READ in Electron's `utility-process.md` on GitHub), which is the (a) route's equivalent.
- A paid Apple developer account is needed for a Developer ID certificate and notarisation (MEMORY; the fee is NOT VERIFIED).

### Sandboxing

- The renderer is sandboxed (READ); it must not host plug-ins. The sidecar is an ordinary process with the user's file rights. A plug-in is arbitrary native code run as the user: no sandbox contains it beyond what the operating system gives a child process (MEMORY). AUv3 runs out of process by design (MEMORY).
- Mac App Store sandboxing would forbid this design; the app ships as a DMG, not through the store (READ in the build config: dmg and zip targets).

### Plug-in scanning crashes

Scanning means loading every installed plug-in. Some crash or hang (MEMORY; PRIOR cites `@audio/host` probing each plug-in in a subprocess). Design: scan in a child process per plug-in with a timeout, write a blocklist, never scan on start without a cached catalogue.

### AGPL and proprietary plug-ins loaded at run time

The question, stated: ReCut is AGPL-3.0-or-later (READ, `THIRD_PARTY.md`). Users will load closed-source plug-ins into a process we ship. Does that create a combined work, and what does the AGPL ask when a plug-in is dynamically loaded? PRIOR found that Ardour's licence file carries an explicit "Plugin Clarification" saying it may load arbitrarily licensed plug-ins "without any implications for either Ardour or the plugin" (PRIOR, not re-read); that is Ardour's statement about its own code, not law and not binding here. A sidecar as a separate program speaking a protocol is the shape that makes the "separate works" reading easiest (MEMORY, not legal advice). **A lawyer's reading is the owner's call. I give no legal advice.** Two things are easy to do either way: keep the sidecar and the app as separate programs, and add a plain statement in `THIRD_PARTY.md` (it already says third-party plug-ins "carry their own EULAs", READ).

Other licence points: MIT (VST3, CLAP) and ISC-style (LV2) notices must be kept (READ); JUCE under AGPLv3 means the sidecar is AGPL source-available, which this repository already is; selling closed binaries would require a commercial JUCE licence (READ that the dual licence exists; price and EULA text NOT VERIFIED).

### Other risks

| Risk | Note |
|---|---|
| The CI workflow has never run | Every native stage depends on it. First task of stage 1 is a green run of the existing three-OS build. |
| Apple silicon vs x86_64 plug-ins | An arm64 sidecar cannot load an x86_64-only plug-in (MEMORY). Later: a second sidecar under Rosetta. |
| Linux Wayland | Foreign window embedding is poor under Wayland (PRIOR, MEMORY); sidecar-owned windows avoid it, but X11 expectations remain. |
| Plug-in installers and licence dialogs | Many commercial plug-ins show their own licence or login windows; the sidecar must not hang the audio path (design). |
| Trademark | No "VST" in names (READ). |
| No sound heard | Nobody has listened to any of this and nothing has been compared with a real plug-in or unit. |

---

## 6. Recommendation and staged plan

**Recommendation.** Build architecture (b): a separate native sidecar, written in C++ with JUCE as the toolkit if a first spike confirms it saves time, and keep the engine and the project document in JavaScript. A sidecar is the one shape that survives a plug-in crash, owns the editor windows, can be signed as its own executable, and gives an offline bake that works the same way live and in export. Treat (d), a bake and a stem and MIDI export, as the safe fallback that costs almost nothing; I would not do (a) first.

The agent machine is Linux with no audio device and no Mac. So proof on the owner's Mac needs the CI Mac runner and then the owner's own test.

Agent-rounds below are **guesses** (a round is one lead plus helpers).

| Stage | What it adds | Proof | Build tools on the build machines | Size (guess) |
|---|---|---|---|---|
| **0. Prerequisite** | A green run of the existing `build.yml` on all three runners; no plug-in work yet. | The workflow's artifacts exist. | Already in the workflow: Node 22, npm, electron-builder. | 1 round (the workflow has never run) |
| **1. One effect, one platform (offline)** | Sidecar `plughost` with `scan` and `bake-effect`: loads one VST3 or CLAP effect, processes a WAV, writes a WAV; Electron main spawns it; a menu command "Bake with plug-in" on one track. First platform: **Linux** (where agents can run it), then the CI Mac and Windows runners. | Null test and delay test against a plug-in built from MIT SDK material (a gain, a known delay); a crash test (a corrupted bundle leaves the app up); the engine self-checks pass with a fake sidecar. | CMake, a C++17 compiler (GCC 13 or newer on Linux per the VST3 README, PRIOR), Linux window and audio development packages, the VST3 SDK (MIT) and CLAP headers (MIT), JUCE if the spike chooses it; macOS runner: Xcode command line tools; Windows runner: MSVC. Exact package lists NOT VERIFIED. | 2 to 3 rounds |
| **2. Live insert effects** | A Web Audio node per plug-in with ring buffers, a bridge to the sidecar, latency compensation, dropout counter, bypass. | Loopback null test after latency alignment; a 10-minute run with no underruns, counters printed; live equals offline bake within a stated tolerance. | As stage 1. | 3 to 4 rounds |
| **3. Instruments** | Plug-in instrument tracks: notes with sample offsets, locks as parameter changes, polyphony ids. | Note onset sample equals the scheduled sample in a bake; live jitter bounded. | As stage 1. | 2 rounds |
| **4. Editor windows and recall** | Native windows, parameter edits back into the document, state files in the project bundle, missing-plug-in placeholder, AU on macOS if not already. | A manual test per operating system with one free plug-in: open, move, close, save, reopen, same position; one undo step per gesture. | As stage 1; macOS: signing identity and the entitlements above. | 3 to 4 rounds |
| **5. More formats and signing** | CLAP and LV2 where missing, scan hardening, a notarised macOS build with the sidecar, an x86_64 sidecar under Rosetta only if asked. | Owner tests on the Mac; a notarised build installs without a warning (needs the owner's Apple account). | Apple Developer membership and signing secrets in the repository's secrets (as the workflow comments describe). | 2 to 3 rounds |

Total, a guess: 13 to 18 rounds. Stage 1 alone is enough to answer "does this work at all", and costs about a sixth of that.

---

## 7. Questions for the owner (one line each)

1. Is native C++ in the desktop app acceptable (a small second program shipped inside the installer)? yes / no
2. Which platform first: your Mac (macOS), Windows, or Linux? (Agents can only test on Linux; the Mac needs the CI build and your hands.)
3. Which Mac is it: Apple silicon or Intel, and which macOS version?
4. Instruments, effects, or both first? (I recommend effects first: simpler timing.)
5. Is CLAP-only (plus VST3) acceptable as a first stage, with AU after, or must AU be in the first stage?
6. Which plug-ins do you actually want to load? Please list five or ten, with format and platform (`memory.md` already waits on this).
7. Is a Developer ID certificate and notarisation (a paid Apple account) something you will provide, or do macOS builds stay unsigned?
8. AGPL and closed plug-ins: do you want a lawyer's reading before the first release that can load plug-ins? I give no legal advice.
9. Do you ever plan to sell closed binaries? (If yes, JUCE needs a commercial licence; if not, the AGPL option is fine.)
10. Is the fallback acceptable meanwhile: export stems and MIDI, and use your own DAW for plug-ins? yes / no
