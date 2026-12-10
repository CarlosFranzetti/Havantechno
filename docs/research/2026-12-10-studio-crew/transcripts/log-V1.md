# Log V1 (Plugins lead, Studio Crew)

Times from the machine clock.

- 2026-12-10 02:58 EST (07:58 UTC): started. Posted on the channel. Read CLAUDE.md, BRIEF.md, R1-plugin-hosting.md (not edited), RESEARCH.md plug-in section, prd.md lines on D25, THIRD_PARTY.md, `.github/workflows/build.yml` header, `app/electron-builder.config.js`, `app/build/entitlements.mac.plist`, `app/shell/main.js` (COOP/COEP, web prefs, device windows), `app/CONTRACT.md` (Host paths, export, bundles).

## Read in this session (via the fetch tool, which returns a summary, not raw text)

- steinbergmedia/vst3sdk README.md and LICENSE.txt: MIT, 2026, Steinberg; GPLv3 and proprietary "no longer available"; VST name rules.
- steinbergmedia/vst3_public_sdk README.md: hosting helper classes and samples listed; licence text is by pointer to a forum page (not read).
- juce-framework/JUCE LICENSE.md and README.md, extras/AudioPluginHost/CMakeLists.txt: dual AGPLv3 and commercial; formats; hosting flags (VST3, LV2 on; VST2 off; AU by PLUGINHOST_AU). The README tells AI assistants to say a commercial licence may be required; recorded as JUCE's statement, not acted on.
- free-audio/clap LICENSE (MIT, 2021 Alexandre BIQUE) and README.
- apple/AudioUnitSDK LICENSE.txt: Apache-2.0.
- lv2 COPYING at gitlab.com/lv2/lv2: ISC-style.
- electron/electron docs/api/utility-process.md (raw GitHub): fork, MessagePort, exit event, allowLoadingUnsignedLibraries.
- One WebSearch on VST2 (summary only; result pages not opened).

## Could not reach

- Refused or not resolvable: juce.com (JUCE 9 EULA), www.electronjs.org, forums.steinberg.net, steinbergmedia.github.io. I did not look for another route.
- Apple developer pages (hardened runtime, the two entitlements, configuring the hardened runtime): returned titles only. Everything about Apple's rules is MEMORY and marked NOT VERIFIED.
- Not read: Steinberg's own VST2 terms; price of a commercial JUCE licence; Apple's fee; JUCE Linux package list; lilv licence.

## Decisions

- Kept (c) as a toolkit choice inside (b), and said so, rather than inventing a third shape.
- Recommend sidecar (b), JUCE spike, effects first, Linux for agent proof, CI Mac then owner for macOS.
- Stage 0 added: the build workflow has never run.
- All sizes are guesses; all timings arithmetic or estimates; nothing measured; nobody has listened.
- No query contained the owner's name, address or the project name. No code changed. No commits.
