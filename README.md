# SpelunkrTV for Xbox Dev Mode UWP (Unofficial UWP port)

The app opens [Spelunkr's TV view](https://spelunkr.tv/?tv) in a UWP WebView2 window and maps Xbox controller input to the TV controls. An internet connection is required.

## Install on Xbox

1. Enable Developer Mode on the Xbox. Sign in and enable Xbox Device Portal in Dev Home.
2. From the GitHub release page, download `SpelunkrTV.UWP_1.0.0.0_x64.msix` and the five `.appx` dependency files to a PC.
3. Put the Xbox and PC on the same network. On the PC, open the Xbox Device Portal address shown in Dev Home.
4. In **Deploy apps**, select the MSIX, add all five `.appx` files as dependencies, then select **Install**.
5. Launch **SpelunkrTV** from Dev Home.

## Controls

- **D-pad or left stick:** Move through the guide and controls
- **A:** Select or open the station controls
- **B:** Back
- **X:** Play or pause
- **Y:** Last channel
- **LB / RB:** Channel down / up
- **LT / RT:** Rewind / fast forward 15 seconds

While watching, press **A** to open the station controls. Use left and right to choose an option. Select **Menu** to open display and playback settings. Use up and down in that menu. At the leave screen, use the D-pad to choose **Stay** or **Leave**, then press **A**.

## Build

On Windows, install Visual Studio 2022 with the UWP development workload and Windows 10 SDK. Run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\Build-DevPackage.ps1
```

The script creates a signed x64 MSIX and gathers its required framework packages for a release.

## Source

This is an Xbox UWP port. The app, packaging, controller handling, and Archive video URL handling are implemented in this project. The Spelunkr website and media are loaded from their hosts at runtime.
