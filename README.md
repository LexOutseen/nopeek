<div align="center">
  <img src="extension/assets/brand.webp" width="100" alt="NoPeek mascot">
  <h1>NoPeek</h1>
  <strong>Browse on your terms. Hide unwanted images.</strong>
  <p>On-device image filtering for Chromium browsers by Outseen Digital</p>
  <p><a href="#try-it-locally">Install locally</a> · <a href="#how-filtering-works">How it works</a> · <a href="PRIVACY.md">Privacy</a> · <a href="CONTRIBUTING.md">Contribute</a></p>
  <img src="docs/images/options.png" width="940" alt="NoPeek settings showing four protection levels and controls for revealing images">
</div>

NoPeek covers images you would prefer to skip. Hide spoilers using a phrase, check sensitive images with local AI, or cover every supported image during a reading session. A click or a press can reveal an image when you want to see it.

## A closer look

<table>
<tr><th>Quick controls</th><th>Choose a cover</th><th>Dark mode</th></tr>
<tr>
<td width="33%"><img src="docs/images/popup.png" alt="Popup with protection controls"></td>
<td width="33%"><img src="docs/images/popup-cover.png" alt="Nine image cover choices"></td>
<td width="33%"><img src="docs/images/dark.png" alt="Dark popup with AI protection active"></td>
</tr>
</table>

**Try a spoiler filter.** Open Settings → Word filters, add <code>spoiler</code>, and type <code>Season finale spoiler</code> into Test a phrase. The tester highlights the match without adding the sample caption to your list.

<table>
<tr><th width="50%">Word filters</th><th>Image detection</th></tr>
<tr><td valign="top"><img src="docs/images/words.png" alt="Custom phrases and nine built-in lists"><br>Choose topics and check captions, filenames or accessibility labels.</td>
<td valign="top"><img src="docs/images/ai.png" alt="AI sensitivity and category controls"><br>Adjust sensitivity and categories. Test a local image before changing your browsing settings.</td></tr>
</table>

## Try it locally

**V1.0 is a source release.** Build before loading the extension. See [model provenance and redistribution](docs/MODELS.md) for details.

Use a recent Node.js release with npm, and a desktop Chromium browser with extension support. From the repository root run

~~~sh
npm ci
npm run build
~~~

1. Open <code>chrome://extensions</code> or <code>edge://extensions</code>.
2. Enable **Developer mode** and choose **Load unpacked**.
3. Select the **extension/** directory. Pin NoPeek and open a regular web page.

The first build downloads the COCO-SSD files from Google and verifies six SHA-256 checksums. Later builds reuse verified files. NSFWJS model definitions come from the locked npm package. No model downloads are required during browsing.

## How filtering works

- **Page checks** find images and compare nearby text against your rules. Broad site access lets the extension work across pages and image hosts.
- **Local inference** uses TensorFlow.js in an offscreen document. NoPeek can request an image from its original host for analysis or pixelation. [Network and storage details](PRIVACY.md)
- **Covers** include blur, pixelation, patterns and custom artwork. Set a site exception, schedule a profile or use the side panel to adjust protection.
- **Keyboard shortcuts** toggle protection with <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>N</kbd> or reveal a page with <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> when allowed.

AI can miss content or hide harmless images. Browser-restricted pages and some media cannot be filtered. Covering an image does not prevent the website from downloading it.

<details>
<summary>First-run walkthrough</summary>

![Welcome to NoPeek](docs/images/welcome.png)

</details>

## For contributors

| Path | What lives here |
| --- | --- |
| extension/content.js | Page observation, image checks and covers |
| extension/background.js | Settings, commands and offscreen coordination |
| extension/ui/ | Popup, side panel and settings |
| src/ | Inference backends and model adapters |
| scripts/ | Model preparation, icon generation and tests |

See [development and testing](CONTRIBUTING.md), [security reporting](SECURITY.md) and [third-party notices](NOTICE.md).

## License and support

Original source code is distributed under [GPL-3.0-only](LICENSE). Branding, screenshots, third-party dependencies and model files have separate terms described in [NOTICE.md](NOTICE.md).

Built by **Outseen Digital** · [Support development](https://buymeacoffee.com/outseendigital)
