# Mado extension

Lets Mado drive and inspect your apps from the outside, so the apps themselves never change.

- Adds Mado's agent to each of Mado's screens (and only those: everywhere else it switches itself off).
- Lets pages that refuse to load in a frame load inside Mado's screens. That rule only applies to frames that Mado itself opens.

## Install (once)

1. Download this folder (or the `mado-extension.zip` from the latest release) and unzip it.
2. In Chrome, go to `chrome://extensions` and switch on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `extension` folder.
4. Reload Mado. The Mirror button lights up when Mado sees the extension.

Chrome lists the permission as "read and change all your data on all websites" because the agent has to be able to run inside whatever app you load. It does nothing outside Mado's screens.
