# Mouse tilt

On a desktop the player turns on **Myš** and points inside the board. The ball follows the pointer. While **Myš** is on, device tilt does not move the ball. Turning **Myš** off returns control to the sensor.

## Sub-features

- `mouse-arm` shows the mouse overlay.
- `mouse-roll` applies force from the pointer.
- `mouse-suppresses-sensor` ignores device tilt until **Myš** is turned off.

## How to get to it (user POV)

- Start a level from the menu.
- Click **Myš**, or press `M` while focus is outside a text field.
- Move the pointer over the board.

## Driving it with Playwright

Preconditions:

- Doctor passed.
- `startGameFromMenu(page, 0)` has returned. The ball body exists.

- **Idle pointer.** Move over the canvas before clicking **Myš**. `tilt.isMouseArmed()` is false and `#tilt-maze-mouse-overlay` is hidden.
- **Arm.** Click the button named `Myš`. The overlay `#tilt-maze-mouse-overlay` is visible.
- **Roll right.** Move the pointer to the right of the canvas center. `tilt.update(16, 1).ax` is greater than 0.02.
- **Disarm.** Click **Myš** again. The overlay is hidden.
- **Sensor before arming.** In a mobile context, call `setCdpTilt(page, { beta: 28, gamma: 5 })`. The absolute `ay` is greater than 0.03.
- **Sensor while armed.** Click **Myš**, call `setCdpTilt(page, { beta: 28, gamma: 5 })` again, and move the pointer to the right of the canvas center. `ax` is greater than 0.04 and the absolute `ay` stays below 0.2.
- **Sensor after disarm.** Click **Myš** off, call `clearCdpTilt(page)`, then call `setCdpTilt(page, { beta: 38, gamma: 8 })`. After 8 `tilt.update` calls, the absolute `ay` is greater than 0.03.
- **Spec.** `tests/e2e/mouseTilt.spec.ts`.

## Gotchas

- `setCdpTilt` and `clearCdpTilt` live in `tests/e2e/helpers/playwrightTilt.ts`. One CDP override emits one orientation event, and the game ignores orientation samples older than 550 ms (`src/tiltMapping.ts`). For that reason, `setCdpTilt` resends the override every 200 ms until `clearCdpTilt`.
- `driveMouseTilt` clicks **Myš** itself. A second click before the helper turns the mode off.
