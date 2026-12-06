# Cutting Crew: brief (5 December 2026 ET)

The owner, 5 December: "Can you give me an [mp3] of the V3, fourth pass after the Ear Crew. And also an [mp3] of any newer renders progressively until today and finally generate a new one using the 909. Do them via subagents running in [parallel] you organize and orchestrate make no mistakes and have them titled and a description beneath and in the metadata and the artist is Los".

What that was read as. "V3, fourth pass after the Ear Crew" is the title of the first player on the Render Room page (https://claude.ai/artifact/D9a1XyaKNManzV714jEUzj): the fourth full render of the V3 song, made at 4:30 AM ET on 24 October 2026 from the Ear Crew's last iteration (commit a339db5). That page's audio files were still held by the artifact service, so the file itself is delivered, tagged and not re-encoded. "Newer renders progressively until today": the renders published after it (the drum voices and the three synth demos of 11 November, the chorus demos of 27 November), then the same material rendered from today's tree, then the V3 song from today's tree. "A new one using the 909": the V3 song with its drums played by the sampled 909 kit (the coordinator's ruling: the Rob Roy recordings, which need nothing from `local/`).

Thirteen files, four agents in parallel, each writing only into its own folder under the git-ignored `tools/out/mp3/`:

| Agent (model) | Tracks | Task |
|---|---|---|
| R1 (Sonnet) | 1 to 7 | Tag the five Render Room files without re-encoding; encode and tag the two chorus demos of 27 November from their WAVs. |
| R2 (Opus) | 12 | The V3 song from today's tree, with the 24 October settings; measured against the 24 October render. |
| R3 (Opus) | 8 to 11 | The four demos of 11 November from today's tree (patterns recovered from the session's transcript, or reconstructed and labelled so); measured against the originals. |
| R4 (Opus) | 13 | The V3 song with its drums on the sampled 909, each replaced track matched in level to the track it replaces; measured against the plain V3. |

The common specification the agents follow is below, as written to `tools/out/mp3/SPEC.md` at dispatch.

## MP3 deliveries for the owner: common specification (coordinator, 5 December 2026 ET)

The owner asked for MP3 files of the app's renders, each "titled and a description beneath and in the metadata", artist **Los**.
Every agent follows this file exactly, so the set is uniform. Write only inside your own folder `tools/out/mp3/<your id>/`
(git-ignored) and your scratch folder. Change no tracked file of the repository; commit nothing; never use git stash,
checkout, restore, reset or clean in the shared tree (a `git worktree` in your scratch folder is fine). Never read `local/`.

## Encoding
- From a WAV: `ffmpeg -i in.wav -codec:a libmp3lame -b:a 192k -ar 44100 -id3v2_version 3 -write_id3v1 1 <metadata> out.mp3`.
- An existing MP3 that is only being tagged is NOT re-encoded: `-codec:a copy` (the audio bytes must stay the render they were).
- Keep the WAV beside the MP3 (same base name) when you rendered it.

## Metadata (ID3), every file
- `title`   the title given to you in your task, exactly.
- `artist`  `Los`
- `album`   `Recut renders`
- `date`    the year-month-day the audio was rendered (not today, for an old render).
- `track`   the number given to you, as `N/13`.
- `comment` the description: plain sentences, at most 600 characters, no line breaks. It says what the file is, when it
            was rendered and from which state of the code (commit), and what is known about it by measurement. It must not
            say or imply that anyone listened to it or that it was compared with a real instrument or with the record by
            ear: nobody has. Every number in it is one you measured or one you quote from a named record in the repository.
- `genre`   `Electronic`
After writing, read the tags back with `ffprobe -show_entries format_tags` AND with a second reader (python `mutagen`,
installed with pip into your scratch folder or a venv, never into the repository) and confirm title, artist and comment
are present and identical to what you set.

## Files and sidecar
- File name: `NN - <title with / : ? * " < > | removed>.mp3`.
- Beside each MP3 write `<same name>.json`: {"track": N, "title", "artist": "Los", "album", "date", "description" (the
  same text as the comment), "seconds", "bitrate", "sampleRate", "channels", "lufs" (integrated, BS.1770: `ffmpeg -i f
  -af ebur128=peak=true -f null -` or `python3 tools/score.py`), "truePeakDb", "samplePeakDb", "silentSeconds" (longest
  run under -70 dBFS inside the music, not the tail), "source" (how the audio was made: command, commit, or where the
  existing file came from, with its sha256), "notVerified": [..]}.

## Checks before you hand back (all must hold, or say exactly which does not)
- The MP3 decodes without error end to end (`ffmpeg -v error -i f -f null -`), its length is what you expect, it is not
  silent, it is stereo 44.1 kHz, and its sample peak is at or under 0 dBFS (report it).
- Tags read back correctly by both readers.
- Hand back as text (do not write a report or log file): for each file its path, title, description, length, LUFS,
  peaks, how it was made, and what you did not verify. Report only numbers you measured in this run.
