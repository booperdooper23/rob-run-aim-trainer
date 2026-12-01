# Rob Run Aim Trainer (private)

A fan-made aim trainer for ROB RUN: firing range, vehicle range and cop-wave survival on Sale Center
and the Looty Bay locations, with play-with-friends by code. **Private repo, not for public release**
(it uses Rob Run's own models, maps and sounds, so it's for me and a few friends only).

## Download
1. Under **Releases** on the right side of this page, click **Rob Run Aim Trainer** (the one marked *Latest*),
   or go straight to the [latest release](../../releases/latest).
2. Under **Assets**, download **Rob.Run.Aim.Trainer.zip** (about 557 MB).
3. Unzip it anywhere and run `Rob Run Aim Trainer.exe`. Keep the files that come with it in the same folder.

Windows will say "Windows protected your PC" because the exe isn't code-signed: click **More info → Run anyway**.

Don't use the green **Code → Download ZIP** button: that's the whole repo with all the source and tools (about 1 GB).
The release zip is just the trainer.

## Is it safe? Check it yourself
- **VirusTotal:** https://www.virustotal.com/gui/file/fa79b5c19908bfba12f6e68eae79e366218620306e7cd5fa9065df197a07e925 (scan of the exact exe).
- **SHA-256 hashes:** the exe's hash is in `SHA256SUMS.txt`, and the release page lists the zip's hash next to the download.
  Check your copy in PowerShell: `Get-FileHash "Rob Run Aim Trainer.exe"`
- **What the exe does** (all ~80 lines are in [`launcher/Program.cs`](launcher/Program.cs)):
  1. Starts a tiny web server on `127.0.0.1` (your own PC only, port 47615) that serves the `www` folder next to it.
     It refuses any path outside `www`.
  2. Opens that page as a fullscreen app window in Microsoft Edge or Google Chrome, using its own browser profile
     in `%LocalAppData%\RobRunAimTrainer\browser` (settings and stats are saved there).
  3. When you press Quit, it closes that window and exits.
  It doesn't install anything, touch the registry, run as admin, or download/run other programs.
- **Build the exe yourself:** Actions tab → *Build launcher exe* → *Run workflow*. GitHub builds it from
  `launcher/` on its own Windows machine; download the artifact and use it instead of the one in the zip.
  Or locally with the .NET 8 SDK: `dotnet publish launcher -c Release -o out`.

## Network use
Everything runs offline except **Play with friends**, which connects players directly (WebRTC) using
PeerJS's public matchmaking server (`0.peerjs.com`) and Google/Cloudflare STUN servers to find each other.
Only game data (positions, shots, hits, names) is sent, and only to the players in your game.

## What's in here
| Folder | What |
|---|---|
| `launcher/` | The exe's full source (C#, .NET 8) and icon |
| `game/src/` | The game's source: JavaScript, HTML, CSS (`net.js` is the multiplayer code) |
| `game/build.py` | Packs `game/src` plus the exported game data into the `www` folder |
| `tools/` | Python scripts used to export maps, characters, guns, cars and sounds from Rob Run's files |
| `dist/` | The built, ready-to-run trainer (exe + game data, maps, sounds) |
