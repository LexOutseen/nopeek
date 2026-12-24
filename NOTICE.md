# Code, artwork and third-party notices

Copyright Outseen Digital. Original NoPeek source is licensed under [GPL-3.0-only](LICENSE). The license does not grant trademark rights. Please identify independent builds clearly.

Outseen Digital reserves the NoPeek name, mascot and logo. Onboarding artwork and screenshots remain separate from the code license. The code license does not grant a standalone artwork license. Replace reserved artwork and branding before distributing a separately branded fork. The synthetic images in test/fixtures are provided for testing this project.

## Dependencies and model data

- [TensorFlow.js](https://github.com/tensorflow/tfjs) and [COCO-SSD](https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd) use the [Apache 2.0 license](extension/Apache-2.0.txt) for their code.
- [NSFWJS](https://github.com/infinitered/nsfwjs) 4.4.0 is MIT licensed. The build uses its MobileNetV2 and MobileNetV2Mid definitions. See [third-party licenses](extension/THIRD_PARTY.txt) for the package notice and bundled helpers.
- The COCO-SSD model is obtained from the TensorFlow.js model bucket during build. See [the loader](scripts/prepare-model.mjs) and [checksums](scripts/people-sha256.json). This repository does not relicense upstream weights or datasets. The source release excludes both model families. Read the [model review](docs/MODELS.md) and [upstream MIT notice](extension/NSFW-MODEL-LICENSE.txt) before distributing builds.
- Lucide SVGs retain their [notice](extension/assets/lucide-LICENSE.txt). [Plus Jakarta Sans](extension/assets/fonts/plus-jakarta-sans-LICENSE.txt) and [JetBrains Mono](extension/assets/fonts/jetbrains-mono-LICENSE.txt) retain their SIL Open Font License texts.

Retain generated bundle notices when distributing a build. Include the corresponding source for the version distributed.

Browser logos in the README are from [browser-logos](https://github.com/alrra/browser-logos). They identify the corresponding browsers. All marks belong to their respective owners and do not imply endorsement.
