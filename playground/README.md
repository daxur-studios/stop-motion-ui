# Playground

The two Angular examples mirror the workflows an agent records. The walkthrough buttons jump to example states. **View recipe** shows the same source the CLI runs. Direct capture routes omit the navigation, source and walkthrough panel.

| Example | Interactive | Capture | Recipe |
| --- | --- | --- | --- |
| Support inbox | `/inbox` | `/capture/inbox` | [inbox.video.mjs](../demos/inbox.video.mjs) |
| Auto camera | `/rover` → Auto camera | `/capture/rover` → Rock pass | [occlusion.video.mjs](../demos/occlusion.video.mjs) |
| Crossing traffic | `/rover` → Crossing traffic | `/capture/rover` → Traffic | [traffic.video.mjs](../demos/traffic.video.mjs) |
| Compare traffic | `/compare.html` → Start drive | `/compare.html` | [compare.video.mjs](../demos/compare.video.mjs) |
| Live camera | `/compare.html?live` → Start drive | `/compare.html?live` | [live.video.mjs](../demos/live.video.mjs) |
| Rover traverse | `/rover` | `/capture/rover` | [rover.video.mjs](../demos/rover.video.mjs) |

## Run from the repository root

Build the recorder with `npm run build:package`. For interactive work use `npm run dev` on port 4221. For a clean automated check use `npm run build:playground`, then `npm run check:playground` against an isolated local server. Use the machine-wide queue for browser checks where required. Run `npm run demo:inbox` or `npm run demo:rover` after the build. Each command starts and closes its own server on loopback port 4239. Set `PLAYGROUND_URL` to reuse your running dev server instead. The scripts expect local Daxur Kokoro. Add `-- --narration off` for a functional rehearsal without a provider.

The [ticket actions](../demos/tickets.mjs) are used both by the browser check and by the narrated recipe. Only the demo injects paced clicks. Avoid passing a Playwright Test spec directly to the recorder.

## Local 3D packages

The demo uses the framework-free `triangular-engine/demo-kit` entry with a Three.js scene. Use a local engine build exporting `interpolateDemoCameraPose`, `projectDemoBoundsPx`, `DemoSightLines`, `chooseDemoShot` and `DemoFollowCamera`. Run `npm run build:triangular-engine` in the engine workspace after updating it. The playground resolves a sibling triangular-workspace checkout by default. To use other locations, point these variables at **package folders** containing package.json, including an extracted local archive if desired.

```powershell
$env:TRIANGULAR_ENGINE_DIR = 'D:\code\triangular-workspace\dist\triangular-engine'
$env:THREE_DIR = 'D:\code\triangular-workspace\node_modules\three'
npm run build:playground
```

The updated local engine still identifies as 0.2.0. Older builds with the same version may lack the forecast helper. Use Three.js 0.187.0. Preparation bundles only the rover entry into an ignored directory. Rerun the build or restart dev after changing the rover module or either local package. A missing package leaves an explanation on the rover page and the inbox remains usable. Nothing is downloaded at startup.

## Directing a game demo

Click either vehicle to track the pair. **Wide** stays fixed over the route. **Side follow** and **Chase** use Triangular DemoKit directions. Change views while driving or paused. The camera glides from its current pose and cuts directly if the browser requests reduced motion. At the end of the route the relay lights up and its label follows the mast. **Drive again** resets the signal.

The [recording recipe](../demos/rover.video.mjs) waits on the host's scene state. The following are playground hooks a game can adapt. They are separate from the recorder and Triangular testing.

- Wait for `[data-ready=true]` or surface `[role=alert]`. On the clean route, read `window.roverDemo.read().target` before driving. Pass those viewport coordinates directly to `video.clickAt`. The canvas uses a raycast to pick a vehicle.
- After a camera input, wait for both the requested `camera` and `!transitioning`. Wide uses DemoKit's `free` mode. The [camera code](shots.mjs) asks DemoKit to interpolate distance, elevation, bearing and aim separately to avoid cutting across the convoy.
- Check `actors` for each label, projected target, `tracked` flag and `inside` status. Each frame projects the eight corners of a vehicle-sized box. This tests framing. A game with terrain or other objects between the camera and subject also needs an occlusion check.
- Gate the closing narration on `event === 'relay-online'`. The [scene](rover.mjs) publishes this when the convoy arrives and the marker is in view. A paused drive can still finish a camera transition.

For Windows hosts with Chrome already installed, set `$env:ROVER_CHROME='1'` to request Chrome with the D3D11 rendering path for the rover recording. The default uses Playwright Chromium. Inspect actual source frame spacing during motion, especially under load. The encoded frame rate alone cannot establish smoothness.

## Seeing past the rocks

Choose **Auto camera** in the walkthrough, then **Drive rover**. That enables Rock pass, tracking and Auto together. To compare manually, try **Side follow** with **Rock pass** checked. Pause when the scout disappears, then choose **Auto**. Use **View recipe** while Rock pass is enabled for the exact script or run `npm run demo:occlusion` after building.

The director checks eight points per vehicle, including the three near wheels, against the three outcrop meshes and considers the worse of the two scores. Auto starts 20° above horizontal and can swing behind the convoy at the same height (`trail`). It arcs back to the side after the outcrop clears. Choose any manual angle to override. The uncluttered route remains the default.

For automation, `window.roverDemo.read()` separates requested `camera` from destination `angle`. Wait for `!transitioning && clear`. A vehicle can be `inside` but behind a rock. Its `visibility` is the fraction of sampled landmarks still visible, and `clickable` checks the centre against the active obstacles. The label hides at zero. Verify selection after a click.

## Crossing traffic

Choose **Crossing traffic** and **Drive rover**, or run `npm run demo:traffic` after building. The yellow carrier briefly hides the scout. The camera holds still relative to the convoy. Auto turns and rises to 31° (`bend`) or 39° (`lift`) to see past the slower blue truck. The framing depends on the viewport. Manual views, pausing and replay work on either route.

The game knows both carriers’ speeds and the convoy path. Every 100 ms of forecast time it checks each vehicle independently. Eleven consecutive affected samples for one vehicle span a second. The 2.4 s forecast leaves room for a 1.2 s glide. Every destination, including a return to the side, needs 4.6 s of clear landmarks or a clear path to the end of the drive. That leaves room to hold the shot and glide away again. The director checks subject separation and tries a small turn before a lift or a wider turn down the lane.

`chooseDemoShot` handles the one-second tolerance. The game passes the result to `DemoFollowCamera` with `toleranceS: 0` to avoid a second delay. It waits for two continuously clear simulation seconds with a clear forecast before returning to the side, and spaces automatic changes at least three simulation seconds apart. A pause freezes both timers. A glide can finish while paused. Check `window.roverDemo.read().traffic` and wait for a settled, clear view before interacting. Visibility samples cover the designated obstacles only. This example assumes straight-line truck motion.

Run `npm run check:traffic` for the [clustered traffic checks](check-traffic.mjs). They use the local engine and truck meshes without starting a browser. Six routes at six aspect ratios and two simulation steps cover brief passes, continuous cover, a four-truck convoy and gaps of different lengths. Clear gaps shorter than the 100 ms forecast interval can still look like one obstruction. The full `npm run check:playground` includes these checks.

Run `npm run demo:compare` after building to record four of those routes side by side at 1280×680. The [comparison page](../demos/compare.html) runs two independent cameras from the same drive start. The first pair changes truck spacing at 9 m/s. The second compares a short and a long opening at 1.35 m/s. The angle above each scene is the measured elevation. The path below lists destinations as each glide begins. The recipe checks the path, number of visibility dips, framing and highest elevation across rendered frames. Its 31° limit applies to this layout.

## Live camera

Open `/compare.html?live` or record with `npm run demo:live`. Choose **Start drive** to compare a quick pass with a truck that brakes. Choose **Add a truck** to see how another crossing interrupts the two clear seconds needed to return. While the camera is settled above the convoy, **Side blocked** refers to the preferred view. The raised shot can still be clear.

The scene repeats the same braking manoeuvre for each test. The [director](shots.mjs) receives only current mesh sight lines in live mode. It scores the less visible rover and rejects clipped or overlapping framing. It checks either side of a proposed detour to favour shots with room around the truck. After one continuous second of obstruction, DemoKit can glide on partial cover or cut on total loss. The glide takes up to another 1.2 seconds. New obstructions during a move or the three-second minimum shot can delay recovery further.

`npm run check:traffic` also runs the three live routes at six aspect ratios and two time steps. Checks include a simulated four-second pause, reset, the duration of partial cover and the preferred view's clearance during detours.
