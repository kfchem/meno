# Installing

Meno runs on Windows 10 and 11 (64-bit) and on a Mac with Apple silicon (M1 or later) and macOS 13 or later. It is free, and it keeps itself up to date once you let it.

## Download {#download}

Both downloads are on [Meno's website](/#download), which takes them from the project's [releases on GitHub](https://github.com/kfchem/meno/releases/latest):

- Windows: `Meno_<version>_x64-setup.exe`
- Mac: `Meno_<version>_aarch64.dmg`

The other files in a release are what Meno downloads when it updates itself; you do not need them. There is no build for Intel Macs or Linux.

## On Windows {#windows}

1. Download the installer. If Edge says the file is not commonly downloaded, choose *More actions* (the three dots beside the download), then *Keep*; if it asks again, *Show more*, then *Keep anyway*.
2. Open the installer. If Windows says it protected your PC, choose *More info*, then *Run anyway*.
3. The installer asks nothing. A small window shows while it installs Meno for your account alone, so it needs no administrator's password, and Meno opens when it is done.
4. Afterwards, open Meno from the Start menu or the desktop.

If Meno says that it was started from inside another app, such as a terminal in that app, close it and open it from the Start menu: Windows keeps the settings and plugins of a Meno started that way in the other app's folder, apart from your usual ones.

> Edge and Windows warn about the installer because it is not signed with a certificate they know.

## The first time on a Mac {#mac}

1. Open the disk image and drag Meno into Applications. On an account that is not an administrator's, macOS asks for an administrator's name and password to put it there.
2. Open Meno from Applications. The first time, macOS says it could not verify that Meno is free of malware, and does not open it. Close the message with *Done*; do not move Meno to the Trash.
3. Open System Settings, then *Privacy & Security*. Under *Security*, choose *Open Anyway* beside the line about Meno, and give your password when asked.
4. Open Meno again. If macOS asks once more, choose *Open Anyway*. It remembers this, so you do it once.

> macOS asks because Meno is not notarised by Apple. Open Meno from Applications, not from the disk image: a Meno opened from the disk image cannot update itself.

## The first start {#first-start}

As Meno first starts, a card at the bottom left asks *Set up chemistry?*. Meno makes structures in 3D with a plugin, and the card offers to fetch it from Meno's list of plugins online and set it up once; it names where each part comes from. The card covers nothing and takes no keys: you can draw while it waits.

- *Set up* fetches the list and the plugin, and sets it up. The card says each step as it goes, with how much of the download has come, and names the plugin with its licence and size. *Stop* ends the download at once, and Meno does not ask again. The plugin, RDKit, also finds conformers and stereoisomers, and draws a SMILES Meno's own layout cannot.
- If setting it up needs anything the card did not name, the card asks about that in its place before it goes on.
- *Not now* fetches nothing, and Meno does not ask again. To set chemistry up later, make a structure in 3D: Meno says *Needs a plugin*, with *List the plugins online* (Meno asks first), then *Add RDKit*; where the list was fetched before, *Add RDKit* comes at once. Or add it in Settings, *Plugins*. A SMILES needs no plugin: Meno reads it itself.
- If it fails, the card says why, with *Try again*.

Once that card is done with, and after the first thing you do in Meno - put a structure down, open a file, open Settings - and a pause of a few seconds, a card in the same place asks *Keep Meno up to date?*. With *Keep up to date*, Meno looks on GitHub for a newer version shortly after it starts and once a day while it runs, downloads it in the background (about 20 MB) and installs it when you quit. With *Not now*, it does none of this. You can change your mind at any time in Settings, *Network*, under *Keep Meno up to date*.

While Meno works offline, neither card comes.

## Updates {#updates}

While Meno keeps itself up to date, a new version comes in the background and goes in when you quit; *Restart now* in its notice puts it in at once. On Windows it waits while calculation jobs are waiting or running, because installing would stop them: it goes in when you quit with none.

On a Mac, if Meno is in a folder your account cannot change (Applications, for an account that is not an administrator's), macOS asks for an administrator's name and password as Meno quits with an update. If you cancel, Meno stays as it was.

## The network {#network}

Meno connects to nothing without asking first, and shows every connection as it is made. Each question says what the connection is for and where it goes, and a yes is remembered until you take it back in Settings, *Network*. To work offline, turn on *Work offline* there, or click the network button at the top right of the window: then nothing goes out at all.

On a network that lets connections out only through a proxy, Meno goes through the one set on your computer, by its address: on Windows in Settings, *Network & internet*, *Proxy*, under *Manual proxy setup*; on a Mac in System Settings, under the network's *Details…*, *Proxies*, *Secure web proxy (HTTPS)*. Settings, *Network* then shows the proxy with each connection. A proxy found by a setup script or automatically, a SOCKS proxy, and one that asks you to sign in, do not work with Meno. Where *Network* says *this computer's proxy setting could not be read*, look at how the address is written: a host and a port, such as `proxy.example.org:8080`. In a name or a password written before it, `/`, `?` and `#` are written `%2F`, `%3F` and `%23`, and on Windows `;` and a space `%3B` and `%20`. Where Windows has several proxies, only the first of them can have a name and a password.

## Plugins {#plugins}

Some of Meno's work is done by plugins: the chemistry of 3D structures, conformer searches, optimisations and energies, reading the outputs of calculation programs. The plugin for 3D structures comes from the card [above](#first-start). Any other is added in Settings, *Plugins*, or where Meno offers it as it is needed; Meno asks first, then downloads what it needs into Meno's own folder. Settings, *Plugins* lists them, and adds or removes them. Calculation programs you have installed yourself are used where they are; Meno never downloads them.

## Where Meno keeps its files {#files}

- On a Mac: `~/Library/Application Support/Meno` holds the settings, the plugins and what they downloaded, and the calculation jobs; `~/Library/Caches/Meno` holds what Meno keeps of PDFs and downloaded ligand data.
- On Windows: `%APPDATA%\Meno` holds the settings, and `%LOCALAPPDATA%\Meno\data` the rest, which is large and belongs to this computer alone.

Your own files are wherever you saved them.

## Uninstalling {#uninstalling}

- On Windows: Settings, *Apps*, *Installed apps* (*Apps & features* on Windows 10), Meno, *Uninstall*. The uninstaller offers to delete Meno's data as well.
- On a Mac: drag Meno from Applications to the Trash. To remove its data too, delete the two folders [above](#files).
