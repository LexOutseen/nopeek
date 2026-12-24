<div align="center">
  <a href="#install"><img src="docs/images/banner.jpg" width="100%" alt="NoPeek — Browse on your terms. Hide unwanted images."></a>
  <h1>Browse on your terms</h1>
  <p>Hide spoilers, filter sensitive images or cover every picture while you read.<br>Image checks run on your device.</p>
  <p>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-chromium.zip"><img width="164" height="36" src="docs/buttons/plain/download.png" alt="Download Chromium desktop ZIP"></a>
    <a href="#install"><img width="164" height="36" src="docs/buttons/plain/install.png" alt="Install guide"></a>
    <a href="#contribute"><img width="164" height="36" src="docs/buttons/plain/contribute.png" alt="Contribute"></a>
  </p>
  <p>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-chrome.zip"><img width="164" height="36" src="docs/buttons/plain/chrome.png" alt="Download chrome ZIP"></a>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-edge.zip"><img width="164" height="36" src="docs/buttons/plain/edge.png" alt="Download edge ZIP"></a>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-brave.zip"><img width="164" height="36" src="docs/buttons/plain/brave.png" alt="Download brave ZIP"></a>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-opera.zip"><img width="164" height="36" src="docs/buttons/plain/opera.png" alt="Download opera ZIP"></a>
    <br>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-vivaldi.zip"><img width="164" height="36" src="docs/buttons/plain/vivaldi.png" alt="Download vivaldi ZIP"></a>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-chromium.zip"><img width="164" height="36" src="docs/buttons/plain/chromium.png" alt="Download chromium ZIP"></a>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-firefox.zip"><img width="164" height="36" src="docs/buttons/plain/firefox.png" alt="Download firefox ZIP"></a>
    <a href="https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-safari.zip"><img width="164" height="36" src="docs/buttons/plain/safari.png" alt="Download safari ZIP"></a>
  </p>
  <p><a href="https://lexoutseen.github.io/nopeek/">Website</a> · <a href="https://github.com/LexOutseen/nopeek/wiki">Wiki</a> · <a href="docs/wiki/Mobile.md">Mobile</a> · <a href="#tour">Screenshots</a> · <a href="PRIVACY.md">Privacy</a> · <a href="docs/MODELS.md">AI models</a> · <a href="https://github.com/LexOutseen/nopeek/commits/main/">Latest changes</a></p>
</div>

**Download ZIP** gives you Chromium desktop. Choose a browser above for its own package, or get [Chromium for Android](https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-chromium-mobile.zip). Firefox is temporary. Safari requires Xcode.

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
<td width="33%"><img src="docs/images/popup-active.png" alt="Popup showing protection controls"></td>
<td width="33%"><img src="docs/images/popup-cover-active.png" alt="Cover choices including blur, pixelation, patterns and custom artwork"></td>
<td width="33%"><img src="docs/images/dark-active.png" alt="Dark popup showing AI protection status"></td>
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

Select a browser above and extract its **NoPeek 1.0.2** ZIP. Keep the folder in place. No npm build is needed for packaged downloads.

| Browser | How to load NoPeek |
| --- | --- |
| Chrome, Edge, Brave, Opera, Vivaldi and compatible Chromium browsers | Open the extensions manager, enable **Developer mode**, select **Load unpacked** and choose the folder containing **manifest.json**. Pin NoPeek and refresh your tabs. |
| [Chromium mobile](https://github.com/LexOutseen/nopeek/releases/download/v1.0.2/NoPeek-chromium-mobile.zip) | Use an Android browser that accepts unpacked MV3 extensions with service workers and offscreen documents. Edge mobile support depends on the version. Chrome on Android cannot load this package. |
| Firefox desktop | Open **about:debugging#/runtime/this-firefox**, choose **Load Temporary Add-on** and select **manifest.json**. Reload after restarting Firefox. Android requires developer tools or a signed add-on. |
| Safari | The ZIP contains WebExtension resources. On Mac run **xcrun safari-web-extension-converter** followed by the extracted folder path. Build in Xcode. iOS requires a signed app. |

Chrome and Edge share the desktop build with other Chromium browsers. Physical mobile devices and native Safari browsing remain unverified. [Mobile guide](docs/wiki/Mobile.md)

**Included** · Local sensitive-image checks, custom word filters, site rules and image covers. The optional people detector is excluded from the packages. [Model details](docs/MODELS.md)

## Privacy and limitations

NoPeek reads supported pages to find images, captions and labels. It may fetch an image from its original host again for analysis or pixelation. The host can see that request. NoPeek does not upload images to a cloud classifier.

Covering an image does not stop the site from downloading it. AI can miss sensitive images or cover harmless ones. Some media and browser-restricted pages cannot be filtered. [Read about storage and permissions](PRIVACY.md).

## Contribute

Found a missed image, a layout issue or a browser compatibility gap? [Check existing issues](https://github.com/LexOutseen/nopeek/issues) or open a report with the browser version, protection level, expected result and steps to reproduce. Use a synthetic example and redact any personal details. For sensitive security reports, follow [SECURITY.md](SECURITY.md).

### Build locally

With Node.js 22.13.0 and npm 10, run **npm ci** and **npm run build:browsers** from the repository root. The developer build downloads and verifies additional model files.

### Make a change

1. Start a working branch from **main**. Collaborators with write access can push commits directly to that branch and open a pull request into **main**. If you do not have write access, [open an issue](https://github.com/LexOutseen/nopeek/issues/new) with your proposed change or a link to a patch for review.
2. Follow the [build steps](#build-locally). Edit **extension/** for controls and page filtering, **src/** for AI processing, or **scripts/** for tests and build tools. Rebuild after changing analysis code.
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
  <a href="https://github.com/LexOutseen/nopeek/issues/new"><img width="164" height="36" src="docs/buttons/plain/bug.png" alt="Report a bug"></a>
  <a href="https://buymeacoffee.com/outseendigital"><img width="164" height="36" src="docs/buttons/plain/coffee.png" alt="Support development"></a>
</div>
