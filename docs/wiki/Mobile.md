# Mobile browsers

[Home](Home.md) · [Build instructions](Installation.md)

Phone-width layouts and touch controls can be exercised in an emulator. A mobile installation also needs a browser that accepts the extension package.

| Target | How to try it |
| --- | --- |
| Chromium on Android | Use **dist/chromium-mobile/** where the browser supports unpacked extensions, MV3 service workers and offscreen documents. |
| Firefox for Android | Developer build. Use Firefox Android remote debugging and web-ext with a connected test device. A regular install needs a signed add-on. |
| Safari on iPhone or iPad | WebExtension resources. Convert on a Mac and run a signed iOS app target from Xcode. Enable the extension in Safari settings and allow website access. |
| Chrome for Android and iOS | No supported installation path for this desktop extension ZIP. |

## Chromium on Android

1. Run [the build](Installation.md) on a computer. Copy the entire **dist/chromium-mobile/** directory to the phone, including the model files.
2. In Yandex Browser for Android, open **browser://extensions**, enable Developer mode and use the unpacked extension loader to select **manifest.json** inside that directory. See [Yandex developer instructions](https://www.yandex.com/support/browser-mobile-android-phone/en/personal-settings/extensions).
3. In other Chromium browsers, use their local extension loader if available. Store-only browsers cannot load this folder.
4. Allow site access and follow the device checklist below. Check AI separately with a local photo. Loading the popup alone does not confirm support for offscreen processing.

The compact build passed touch, layout and inference checks in Chromium mobile emulation. Yandex and other Android browsers still need device testing.

## Firefox Android developer test

Build first, install Mozilla web-ext and Android platform tools, and enable remote debugging on a test device. Verify the authorized device with adb devices. Replace DEVICE_ID with its serial.

~~~sh
web-ext run -s dist/firefox -t firefox-android --android-device DEVICE_ID --firefox-apk org.mozilla.firefox
~~~

[Mozilla web-ext documentation](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/)

## Device checklist

1. Grant site access and reload a normal HTTPS page.
2. Tap Everything and verify the page is covered. Try a single tap to reveal when peeking is allowed.
3. Rotate the device. Check the popup, cover drawer, settings search and word filters.
4. Test a small local image, switch apps, return and repeat. Report browser and OS versions, any issue with memory or controls, and redacted screenshots.

Use a test profile. Disable debugging when finished. The unsigned iOS app and extension compiled in Xcode. Real-device validation is pending.
