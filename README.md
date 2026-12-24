<div align="center">
  <a href="#install"><img src="docs/images/banner.jpg" width="100%" alt="NoPeek — Browse on your terms. Hide unwanted images."></a>
  <h1>Browse on your terms</h1>
  <p>Hide spoilers, filter sensitive images or cover every picture while you read.<br>Image checks run on your device.</p>
  <p>
    <a href="https://github.com/LexOutseen/nopeek/archive/refs/heads/main.zip"><img width="164" height="36" src="docs/buttons/compact/download.png" alt="Download the current source ZIP"></a>
    <a href="#install"><img width="164" height="36" src="docs/buttons/compact/install.png" alt="Install guide"></a>
    <a href="#contribute"><img width="164" height="36" src="docs/buttons/compact/contribute.png" alt="Contribute"></a>
  </p>
  <p>
    <a href="#chromium-desktop"><img width="164" height="36" src="docs/buttons/compact/chrome.png" alt="Chrome setup"></a>
    <a href="#edge"><img width="164" height="36" src="docs/buttons/compact/edge.png" alt="Edge desktop and mobile setup"></a>
    <a href="#chromium-desktop"><img width="164" height="36" src="docs/buttons/compact/brave.png" alt="Brave setup"></a>
    <a href="#chromium-desktop"><img width="164" height="36" src="docs/buttons/compact/opera.png" alt="Opera setup"></a>
    <br>
    <a href="#chromium-desktop"><img width="164" height="36" src="docs/buttons/compact/vivaldi.png" alt="Vivaldi setup"></a>
    <a href="#chromium-mobile"><img width="164" height="36" src="docs/buttons/compact/chromium.png" alt="Chromium desktop and mobile setup"></a>
    <a href="#firefox"><img width="164" height="36" src="docs/buttons/compact/firefox.png" alt="Firefox desktop and Android setup"></a>
    <a href="#safari"><img width="164" height="36" src="docs/buttons/compact/safari.png" alt="Safari macOS and iOS setup"></a>
  </p>
  <p><a href="https://lexoutseen.github.io/nopeek/">Website</a> · <a href="https://github.com/LexOutseen/nopeek/wiki">Wiki</a> · <a href="docs/wiki/Mobile.md">Mobile</a> · <a href="#tour">Screenshots</a> · <a href="PRIVACY.md">Privacy</a> · <a href="docs/MODELS.md">AI models</a> · <a href="https://github.com/LexOutseen/nopeek/commits/main/">Latest changes</a></p>
</div>

> **Source download** · [Build NoPeek](#install) before loading it. Choose a browser above for setup instructions.

## Tour

<div align="center">
  <img src="docs/images/options.png" width="100%" alt="Protection overview with controls for explicit images, suggestive images and all images">
</div>

| When you want to… | Try this |
| --- | --- |
| Avoid a season finale spoiler | Add a character name to **Word filters** and enable nearby context. |
| Filter sensitive pictures | Choose **Explicit only** or **Explicit + suggestive**, then adjust AI sensitivity. |
| Read without images | Choose **Everything** and hold to peek at individual pictures. |
| Keep different rules for work and home | Set a website rule or schedule a profile for specific hours. |

<table>
<tr><th>Quick controls</th><th>Nine cover styles</th><th>Dark mode</th></tr>
<tr>
<td width="33%"><img src="docs/images/popup.png" alt="Popup showing protection controls"></td>
<td width="33%"><img src="docs/images/popup-cover.png" alt="Cover choices including blur, pixelation, patterns and custom artwork"></td>
<td width="33%"><img src="docs/images/dark.png" alt="Dark popup showing AI protection status"></td>
</tr>
</table>

<details>
<summary><strong>Explore word filters and local AI settings</strong></summary>

<table>
<tr><th width="50%">Word filters</th><th>Image detection</th></tr>
<tr><td valign="top"><img src="docs/images/words.png" alt="Nine built-in lists and custom phrases"><br>Choose built-in lists or add words. Test a sample caption without saving it.</td>
<td valign="top"><img src="docs/images/ai.png" alt="Sensitivity levels and image categories"><br>Pick categories and adjust sensitivity. Test a local image to see what the filters detect.</td></tr>
</table>

</details>

## Install

1. [Download NoPeek from main](https://github.com/LexOutseen/nopeek/archive/refs/heads/main.zip) and extract the ZIP. Keep the extracted folder in a permanent location.
2. Install Node.js 22.13.0 with npm 10. Open a terminal in the extracted folder containing **package.json** and run

   ~~~sh
   npm ci
   npm run build:browsers
   ~~~

3. Choose your browser below. Keep the build folder on your device and reload the extension after updates.

The first build needs internet access. It installs NSFWJS and downloads six COCO-SSD files from Google, checking each file against a pinned SHA-256 hash. The finished extension runs the models locally. See [model provenance](docs/MODELS.md).

<details>
<summary><strong>What should I see on first launch?</strong></summary>

![NoPeek welcome screen](docs/images/welcome.png)

Open **Settings → Word filters**, add **spoiler**, then enter **Season finale spoiler** in **Test a phrase**. The tester should show a match.

</details>

## Browsers

### Chromium desktop

Chrome, Edge, Brave, Opera, Vivaldi and other Chromium browsers can use the same **extension/** build when they support Manifest V3, extension service workers and offscreen documents. Chrome and Edge are the tested desktop targets. Optional features vary by browser.

Open your browser's extensions manager, turn on **Developer mode**, choose **Load unpacked** and select **extension/**. Pin NoPeek and refresh the page you want to filter.

### Edge

**Desktop** · Follow [Chromium desktop](#chromium-desktop) using **edge://extensions**.<br>
**Mobile** · Check [Chromium mobile](#chromium-mobile) for Android build requirements. Installation depends on the Edge version and available extension APIs. Edge on a physical phone remains unverified.

### Chromium mobile

Use **dist/chromium-mobile/** on Android browsers that accept unpacked Manifest V3 extensions and support service workers and offscreen documents. This build removes desktop-specific permissions, shortcuts and the side panel. See the [Android setup guide](docs/wiki/Mobile.md) for Yandex Browser and other compatible browsers.

Mobile emulation passed in Edge's Chromium engine at 320, 360, 390 and 430 px. Chrome on Android and iOS cannot install this source ZIP. Check your browser's extension support before downloading.

### Firefox

On desktop open **about:debugging#/runtime/this-firefox**, choose **Load Temporary Add-on** and select **dist/firefox/manifest.json**. Grant site access and refresh the page. This build was tested as a temporary desktop add-on. [Firefox for Android setup](docs/wiki/Mobile.md#firefox-android-developer-test) requires developer tools or a signed add-on.

### Safari

Use **dist/safari/** to [generate an Xcode project](docs/wiki/Installation.md#safari-for-mac) on a Mac. The macOS and iOS targets compiled without signing. Installation on iPhone or iPad requires a signed app. [Mobile setup](docs/wiki/Mobile.md)

**Test coverage** · Firefox and WebKit engine checks cover touch controls, filtering and local AI. Native Safari browsing and physical Android and iOS devices still need verification.

## Privacy and limitations

NoPeek reads supported pages to find images, captions and labels. It may fetch an image from its original host again for analysis or pixelation. The host can see that request. NoPeek does not upload images to a cloud classifier.

Covering an image does not stop the site from downloading it. AI can miss sensitive images or cover harmless ones. Some media and browser-restricted pages cannot be filtered. [Read about storage and permissions](PRIVACY.md).

## Contribute

Found a missed image, a layout issue or a browser compatibility gap? [Check existing issues](https://github.com/LexOutseen/nopeek/issues) or open a report with the browser version, protection level, expected result and steps to reproduce. Use a synthetic example and redact any personal details. For sensitive security reports, follow [SECURITY.md](SECURITY.md).

### Make a change

1. Start a working branch from **main**. Collaborators with write access can push commits directly to that branch and open a pull request into **main**. If you do not have write access, [open an issue](https://github.com/LexOutseen/nopeek/issues/new) with your proposed change or a link to a patch for review.
2. Follow the [build steps](#install). Edit **extension/** for controls and page filtering, **src/** for AI processing, or **scripts/** for tests and build tools. Rebuild after changing analysis code.
3. Run the checks below from the repository root. Browser tests use temporary profiles and local fixtures. You can set **NP_BROWSER** to a compatible executable instead of installing Playwright Chromium.

~~~sh
npx playwright install chromium firefox webkit
npm run test:engines
npm run test:mobile
npm test
npm run test:load
npm run test:ui
~~~

4. Stage your changes and run <code>node scripts/check-source.mjs</code>. Keep generated bundles, weights, browser profiles, personal images and backups out of Git.
5. [Open a pull request](https://github.com/LexOutseen/nopeek/compare) with a short explanation, test results and screenshots for visual changes. Explain any new permissions or network requests. Only contribute material you have permission to share.

## License

Original code is licensed under [GPL-3.0-only](LICENSE). Artwork, branding, models and third-party components have [separate terms](NOTICE.md).

<div align="center">
  <img src="extension/assets/brand.webp" width="62" alt="NoPeek mascot">
  <p><strong>NoPeek by Outseen Digital</strong><br>Maintained by <a href="https://github.com/LexOutseen">@LexOutseen</a></p>
  <a href="https://github.com/LexOutseen/nopeek/issues/new"><img width="164" height="36" src="docs/buttons/compact/bug.png" alt="Report a bug"></a>
  <a href="https://buymeacoffee.com/outseendigital"><img width="164" height="36" src="docs/buttons/compact/coffee.png" alt="Support development"></a>
</div>
