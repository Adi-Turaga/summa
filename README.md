# Summa

Minimal mental arithmetic practice with optional laptop-hosted run storage. Black background, an arithmetic problem, and an answer field. Correct answers advance automatically; incorrect answers stay on the question.

## Timed and practice modes

Choose **Timed** or **Practice · untimed** from the Mode selector before pressing Start. Both use the same difficulty, operations, operand ranges, and negative-answer setting. Practice has no deadline and shows elapsed time instead of a countdown. Press **Finish** to save it; its history row is marked Practice. Timed mode ends at the configured duration. Both modes work with Local and Server history, including guest names.

## Desktop installation

The desktop package includes its own Node runtime and production web assets. You do **not** need Node.js, npm, or a dev server installed to run a package. Google Chrome or Chromium is required for the separate app window.

Download your platform's archive from the GitHub Actions build artifacts, extract it, and install:

- **Linux:** run `sh install.sh` from the extracted folder. Search for **Summa** in your application launcher.
- **Windows:** run `install.ps1` in PowerShell. Search for **Summa** in Start. Chrome is currently required by the Windows launcher.
- **macOS:** run `sh install-macos.sh`. Open `~/Applications/Summa.app`. The package is unsigned; macOS may require allowing it through Privacy & Security. Chrome or Chromium is required.

Builds are created for the architecture of each CI runner. Linux is tested locally on Fedora. Windows and macOS packages are built by CI; installation and desktop interaction on those systems need platform testing.

To build a package yourself with Node.js 22.22.0 or newer:

```sh
npm ci
npm run package:desktop
```

The archive is `release/summa-<platform>-<architecture>.tar.gz`. Packaging downloads the official Node runtime for the current Node version, platform, and architecture, caches it in `.package-cache`, and includes its license. Internet is required to build; the installed app can run offline.

## Connect your phone to your laptop

1. Open the installed Summa app on the laptop.
2. Open **Settings** and turn **Server** on.
3. Scan the displayed QR code with your phone's camera, using the same Wi-Fi as the laptop.
4. Enter your name and choose **Join**. Completed runs appear in the **Server** tab with that name.
5. The laptop's **Local** tab keeps its own runs separate. To participate in the shared history from the laptop, choose **Server**, start a run, and enter a name when asked.

Turning Server off closes the LAN listener immediately. Laptop use keeps working. The LAN listener starts **off** whenever the local service starts. It only listens on port **1422** while enabled. The local desktop service listens on `127.0.0.1:1421`; it is not exposed to the network.

Keep the laptop awake and connected. The service continues running after the app window closes, so phone access continues while Server is on. To stop sharing, turn the switch off on the laptop. The connection key changes when the service restarts; scan the new QR code on your phone then.

The phone browser does not require an installed app. The desktop code supports Linux, Windows, and macOS; iOS and Android can connect through their browsers. The phone cannot control the server switch. Server runs are shared among connected devices. Local runs are private: laptop Local runs stay on the laptop, and phone Local runs stay in that phone browser. Guests cannot read, overwrite, or delete laptop Local runs through the API. **Delete all runs** applies only to the selected tab. Existing runs from before the tabs were introduced remain in Local.

Each new guest is asked for a name. **Change name** allows another person to use the same device without changing the names on past runs. Names are display labels, not separate user accounts. Difficulty settings remain shared among connected devices. Score and rate values are bold in both tabs.

If the phone loses its connection while the page is still open, completed runs are queued in that browser's local storage and retried when it reconnects. Do not clear browser storage before unsaved runs sync. A newly opened page still needs the laptop available to load the app; this is not an offline-installable phone PWA.

### Network access

Allow inbound TCP **1422** on your laptop's local/trusted network if your firewall blocks the connection. On Fedora, for the current firewall session:

```sh
sudo firewall-cmd --add-port=1422/tcp
```

Use `--permanent` and reload firewalld if you want the firewall rule to survive a reboot. The server switch still closes the listener when off. Some guest Wi-Fi networks isolate devices and will prevent phone-to-laptop access.

The QR code contains the connection address and access key and is generated locally. Scanning it grants access to shared Server history and deletion. It uses a random access key, origin checks, host checks, and authenticated API requests, but local-network HTTP is **not encrypted**. Use trusted Wi-Fi. Do not port-forward this service onto the public internet. An internet deployment would need HTTPS and an account/access model.

## Your data

The laptop stores progress in `progress.json`, with serialized writes and atomic file replacement. Concurrent phone/laptop saves are merged by run ID, so retries do not create duplicate runs. Server records include the participant name and run scope; these fields are retained in backups.

Default storage locations:

- Linux: `~/.local/share/summa/server/progress.json`, or `$XDG_DATA_HOME/summa/server/progress.json`.
- Windows: `%LOCALAPPDATA%\summa\server\progress.json`.
- macOS: `~/.local/share/summa/server/progress.json`.

Application updates preserve the data directory. Browser window preferences and any queued uploads live in the browser profile. Settings includes **Export progress** and **Import progress** for backups and transfers; imports merge by run ID.

### Upgrade from the older file-based desktop app

The new desktop app uses the laptop's data file instead of the old file-URL browser store. The old browser store is preserved, but its runs are not automatically copied.

After updating, to transfer old runs, close other Summa windows and open the packaged `index.html` directly using the same dedicated browser profile. On Linux with the default installation:

```sh
google-chrome --user-data-dir="$HOME/.local/share/summa/browser" \
  --app="file://$HOME/.local/share/summa/app/index.html"
```

In that window, use Settings → Export progress. Reopen Summa through the normal launcher and use Settings → Import progress. The browser development version at port 1420 has its own store; export there to transfer those runs too.

The older Tauri source remains in `src-tauri` for native-development compatibility. Its SQLite database is separate from the new server's JSON store. The supported server-enabled desktop packages use the bundled local service described above.

## Development and verification

```sh
npm ci
npm run dev                 # Browser development at http://localhost:1420
npm run build               # TypeScript check and production web assets
npm test                    # Arithmetic, storage, timing and session tests
npm run test:server         # Auth, toggle, concurrent writes, persistence, deletion
npx playwright install chromium
npm run test:e2e            # Desktop/mobile UI workflows
npm run test:integration    # Packaged app + laptop/phone browser integration
npm run package:desktop     # Build the local platform's standalone package
```

The dev server uses local browser storage and does not expose the host-server switch. Test server mode using the packaged app. To run the packaged service manually, from an extracted package directory:

```sh
./node server.mjs
# Windows: .\node.exe server.mjs
```

Open `http://127.0.0.1:1421`. Optional environment variables are `SUMMA_DATA_DIR` (the directory containing `progress.json`), `SUMMA_PORT` (local UI port), and `SUMMA_LAN_PORT` (phone port). The LAN feature still starts off and is controlled through Settings.

GitHub Actions runs tests and builds Linux, Windows, and macOS packages. Generated packages, downloaded runtimes, browser profiles, tokens, and personal progress are excluded from the source repository.
