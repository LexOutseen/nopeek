<div align="center">
  <a href="#install"><img src="docs/images/banner.jpg" width="100%" alt="NoPeek — Browse on your terms. Hide unwanted images."></a>
  <h1>NoPeek · 1.0 Beta 2</h1>
  <p>Hide spoilers, filter sensitive images or cover every picture while you read.<br>Image checks run on your device.</p>
  <p>
    <a href="https://github.com/fariyaraza621/nopeek/archive/refs/tags/v1.0.0-beta.2.zip"><img src="docs/buttons/download.svg" alt="Download beta source ZIP"></a>
    <a href="#install"><img src="docs/buttons/install.svg" alt="Install guide"></a>
    <a href="#contribute"><img src="docs/buttons/contribute.svg" alt="Contribute"></a>
  </p>
  <p>
    <a href="#browsers"><img src="docs/buttons/chrome.svg" alt="Chrome beta"></a>
    <a href="#browsers"><img src="docs/buttons/edge.svg" alt="Edge tested"></a>
    <a href="#browsers"><img src="docs/buttons/firefox.svg" alt="Firefox beta"></a>
    <a href="#browsers"><img src="docs/buttons/safari.svg" alt="Safari preview"></a>
  </p>
  <p><a href="https://github.com/fariyaraza621/nopeek/wiki">Wiki</a> · <a href="docs/wiki/Mobile.md">Mobile</a> · <a href="#tour">Screenshots</a> · <a href="PRIVACY.md">Privacy</a> · <a href="docs/MODELS.md">AI models</a> · <a href="https://github.com/fariyaraza621/nopeek/releases/tag/v1.0.0-beta.2">Release notes</a></p>
</div>

> **Get the beta from GitHub.** Store links will appear here when the listings go live. The ZIP contains source files. [Build the extension](#install) before loading it in your browser.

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

1. [Download NoPeek 1.0 Beta 2](https://github.com/fariyaraza621/nopeek/archive/refs/tags/v1.0.0-beta.2.zip) and extract the ZIP. Keep the extracted folder in a permanent location.
2. Install Node.js 22.13.0 with npm 10. Open a terminal in the extracted folder containing **package.json** and run

   ~~~sh
   npm ci
   npm run build:browsers
   ~~~

3. For Firefox or Safari, follow the [platform guide](docs/wiki/Installation.md). For Chrome or Edge, open <code>chrome://extensions</code> in Chrome or <code>edge://extensions</code> in Edge.
4. Enable **Developer mode**, click **Load unpacked**, and select the **extension/** folder inside the project.
5. Pin NoPeek, choose your protection level and refresh any pages you already had open.

The first build needs internet access. It installs NSFWJS and downloads six COCO-SSD files from Google, checking each file against a pinned SHA-256 hash. The finished extension runs the models locally. See [model provenance](docs/MODELS.md).

<details>
<summary><strong>What should I see on first launch?</strong></summary>

![NoPeek welcome screen](docs/images/welcome.png)

Open **Settings → Word filters**, add **spoiler**, then enter **Season finale spoiler** in **Test a phrase**. The tester should show a match.

</details>

## Browsers

| Browser | Availability |
| --- | --- |
| Google Chrome 116+ | Desktop beta via Load unpacked |
| Microsoft Edge | Desktop beta tested locally on Windows |
| Mozilla Firefox | Desktop beta tested as a temporary add-on. Load **dist/firefox/manifest.json**. |
| Apple Safari | Developer preview in **dist/safari/**. Requires Xcode on macOS. |
| Firefox for Android | Experimental build. Developer installation only. |
| Safari on iPhone and iPad | Requires a signed iOS target. |

Touch controls and layouts were tested at 320–430 px in Firefox and WebKit. Unsigned macOS and iOS targets compiled in Xcode. Physical phones and native Safari browsing still need verification. [Mobile setup](docs/wiki/Mobile.md) · The side panel is available on supporting browsers. [Help with browser support](#contribute).

## Privacy and limitations

NoPeek reads supported pages to find images, captions and labels. It may fetch an image from its original host again for analysis or pixelation. The host can see that request. NoPeek does not upload images to a cloud classifier.

Covering an image does not stop the site from downloading it. AI can miss sensitive images or cover harmless ones. Some media and browser-restricted pages cannot be filtered. [Read about storage and permissions](PRIVACY.md).

## Contribute

Found a missed image, a layout issue or a browser compatibility gap? [Check existing issues](https://github.com/fariyaraza621/nopeek/issues) or open a report with the browser version, protection level, expected result and steps to reproduce. Use a synthetic example and redact any personal details. For sensitive security reports, follow [SECURITY.md](SECURITY.md).

### Make a change

1. [Fork NoPeek](https://github.com/fariyaraza621/nopeek/fork), clone your fork and create a branch from **main**.
2. Follow the [build steps](#install). Edit **extension/** for controls and page filtering, **src/** for AI processing, or **scripts/** for tests and build tools. Rebuild after changing analysis code.
3. Run the checks below from the repository root. Browser tests use temporary profiles and local fixtures. You can set **NP_BROWSER** to a compatible executable instead of installing Playwright Chromium.

~~~sh
npx playwright install chromium firefox webkit
npm run test:engines
npm test
npm run test:load
npm run test:ui
~~~

4. Stage your changes and run <code>node scripts/check-source.mjs</code>. Keep generated bundles, weights, browser profiles, personal images and backups out of Git.
5. [Open a pull request](https://github.com/fariyaraza621/nopeek/compare) with a short explanation, test results and screenshots for visual changes. Explain any new permissions or network requests. Only contribute material you have permission to share.

## License

Original code is licensed under [GPL-3.0-only](LICENSE). Artwork, branding, models and third-party components have [separate terms](NOTICE.md).

<div align="center">
  <img src="extension/assets/brand.webp" width="62" alt="NoPeek mascot">
  <p><strong>NoPeek by Outseen Digital</strong></p>
  <a href="https://github.com/fariyaraza621/nopeek/issues/new"><img src="docs/buttons/bug.svg" alt="Report a bug"></a>
  <a href="https://buymeacoffee.com/outseendigital"><img src="docs/buttons/coffee.svg" alt="Support development"></a>
</div>
