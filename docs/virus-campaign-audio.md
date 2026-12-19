# Virus: original offline campaign soundtrack

The game uses a single bundled stereo Vorbis score at a time; it does not fetch files, extract the soundtrack to cache, or keep decoded tracks in memory. Five sector scores are attached to the existing planet IDs and eight boss pieces to the actual boss-family IDs. The five stages inside a sector enter at different authored eight-bar phrases instead of restarting the same introduction. A boss score and matching short arrival cue begin on the already-existing boss warning, not on the stage title. Existing weapon/hit/other danger sound mappings are preserved. Launch and in-combat supply playback use additive cues with the prior sound as fallback. No imported recordings, music, or samples.

| Battle context | Main audible idea |
| --- | --- |
| Sector 1 – Signals at Dawn | Lydian glass pluck, felt bass and a restrained electro pulse |
| Sector 2 – Ember Relay | Fast Phrygian syncopation, wire lead and gritty accents |
| Sector 3 – Blue-Glass Current | Dorian six-beat phrasing and mallet over felt |
| Sector 4 – Green Laboratory | Airy lead with lightly swung woody accents |
| Sector 5 – Electric Bloom | Minor electric keys and a straight dance pulse |
| Rusher | Fast staccato vector attack |
| Iron Wall | Five-beat metallic foundry accents |
| Hive | Six-beat mallet and reed stabs |
| Fission | Seven-beat asymmetric strikes |
| Plague Ring | Flowing descending minor-second sequence |
| Gravity Core | Slow dark bass, long glass lead |
| Regenerator | Rising keyboard figure |
| Mirror Lord | Alternate pitch-side reflection and stereo echoes |

“游戏声音总开关” mutes both. “战场配乐音量” defaults to 42 and can be set to zero independently. Existing sound-effect volume retains its prior range. Threat/finish cues stay ahead of the track: accepted warning and large-impact playback temporarily lowers music, and the score stops behind the victory/loss sting. Pause/background holds the playhead; retry and returning to the hangar release it; revival resumes the current stage score. A missing optional track never stops gameplay.

## Reproduce and inspect

1. Use Python with NumPy and an FFmpeg build providing libvorbis.
2. Run "python scripts/make_virus_campaign_audio.py --out app/src/main/assets/virus/campaign/audio".
3. Run "python scripts/test_virus_campaign_audio.py --assets app/src/main/assets/virus/campaign/audio".
4. Use the Android test/build, then exercise a cold offline launch, sector changes, Boss preview, pause/background/resume, loss/revive, master mute and music-only mute on a phone. This desktop file audit is not a real-device playback assertion.

The delivered 23 media files total 17,091,752 bytes (16.30 MiB, excluding the small manifest). The 13 tracks total 1,267.14 seconds. All 23 decode to distinct 44.1 kHz stereo signals; worst decoded peak is -2.44 dBFS and quietest RMS is -19.33 dBFS. The audit checks active musical sections and smooth loop-end slopes as well as file integrity. Vorbis container identifiers may vary on re-encoding; the manifest records the bytes being shipped.
