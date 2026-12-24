# Install NoPeek

[Home](Home.md) · [Mobile](Mobile.md) · [Troubleshooting](Troubleshooting.md)

[Download the current source](https://github.com/LexOutseen/nopeek/archive/refs/heads/main.zip) and extract it. From the directory containing package.json, use Node.js 22.13.0 and npm 10.

~~~sh
npm ci
npm run build:browsers
~~~

The first build downloads model files. Keep the project folder after installation. Only load code you trust.

## Chromium desktop

Open the extensions manager in Chrome, Edge, Brave, Opera, Vivaldi or another compatible Chromium browser. The desktop build requires Manifest V3, service workers and offscreen documents. For Android, see [Chromium mobile](Mobile.md#chromium-on-android). Enable **Developer mode**, click **Load unpacked** and select **extension/**. After rebuilding, click Reload and refresh open pages.

## Firefox desktop

Open about:debugging#/runtime/this-firefox. Choose **Load Temporary Add-on** and select **dist/firefox/manifest.json**. Grant website access, then reload the test page. Temporary installation ends at restart. Normal installation requires signing. The Firefox build uses a background page instead of Chrome's side panel and offscreen APIs.

## Safari for Mac

The **dist/safari/** folder contains WebExtension resources. To create an app, use Xcode on a Mac with the Safari web extension converter.

~~~sh
xcrun safari-web-extension-converter dist/safari
~~~

Review the converter warnings and signing settings. Build and run the macOS target, enable NoPeek in Safari Settings → Extensions and grant website access. [Apple development guide](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari)

## Updates

Keep a private settings backup. Pull or download the new source, rerun both commands, reload the relevant browser build, and refresh the page. The GitHub source ZIP requires a build.
