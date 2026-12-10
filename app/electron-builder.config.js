/* electron-builder configuration (V3, Pressing Crew). Read automatically by `electron-builder` (npm run dist, dist:mac,
 * dist:win, dist:linux). A JS file rather than package.json's "build" key because the macOS signing choice depends on
 * the environment.
 *
 * Signing is never configured here with a secret. electron-builder reads the standard variables itself:
 *   macOS    CSC_LINK, CSC_KEY_PASSWORD (a Developer ID Application certificate); notarisation when APPLE_ID,
 *            APPLE_APP_SPECIFIC_PASSWORD and APPLE_TEAM_ID are set (or the APPLE_API_KEY trio)
 *   Windows  WIN_CSC_LINK, WIN_CSC_KEY_PASSWORD (or CSC_LINK, CSC_KEY_PASSWORD)
 * With no certificate in the environment the build is unsigned, with one exception: an arm64 Mac app must carry at
 * least an ad-hoc signature to launch at all, so without CSC_LINK or CSC_NAME the macOS build asks for the ad-hoc
 * identity "-" and leaves the hardened runtime off (ad-hoc signing and the hardened runtime's library validation do
 * not mix; electron-builder warns about it). The ad-hoc signature needs macOS's codesign, so only a Mac (or the
 * macOS runner) produces it. */
'use strict';
var hasCert = !!(process.env.CSC_LINK || process.env.CSC_NAME);

module.exports = {
  appId: 'io.github.carlosfranzetti.recut',
  productName: 'Recut',
  copyright: 'Copyright (c) Havantechno contributors. AGPL-3.0-or-later.',
  asar: true,
  publish: null,
  directories: { buildResources: 'build', output: 'dist' },
  // The app folder (app/) is the root of this list, so the repository's local/ (the owner's ROM images and unlicensed
  // samples, git-ignored) is outside it and cannot be packed; the two exclusions below also keep out any local/ folder
  // copied under app/ and the ROM folder until the owner makes the repository private (G1). The owner's ROMs reach a
  // packaged app through <userData>/roms/tr909/ (RecutShell.importRoms / readRoms).
  files: ['package.json', 'index.html', 'engine/**/*', 'ui/**/*', 'analysis/**/*', 'solo/**/*', 'shell/**/*', 'assets/**/*',
          '!engine/selfcheck.js', '!**/local/**', '!assets/tr909-rom/**'],
  extraResources: [
    { from: '../tools/separate.py', to: 'tools/separate.py' },
    { from: '../LICENSE', to: 'LICENSE.txt' },
    { from: '../THIRD_PARTY.md', to: 'THIRD_PARTY.md' },
    { from: '../docs/manual', to: 'docs/manual', filter: ['**/*.md'] }
  ],
  artifactName: 'Recut-${version}-${os}-${arch}.${ext}',
  mac: {
    category: 'public.app-category.music',
    icon: 'build/icon.icns',
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }, { target: 'zip', arch: ['arm64', 'x64'] }],
    identity: hasCert ? undefined : '-',
    hardenedRuntime: hasCert,
    notarize: hasCert ? undefined : false,
    gatekeeperAssess: false,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist',
    extendInfo: { NSMicrophoneUsageDescription: 'Recut asks for audio access only so that it can list your audio output devices by name. It does not record.' }
  },
  win: { icon: 'build/icon.ico', target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true },
  linux: {
    category: 'AudioVideo;Audio;Midi',
    icon: 'build/icons',
    maintainer: 'Havantechno contributors <noreply@example.invalid>',
    synopsis: 'A remix DAW',
    target: [{ target: 'AppImage', arch: ['x64'] }, { target: 'deb', arch: ['x64'] }]
  }
};
