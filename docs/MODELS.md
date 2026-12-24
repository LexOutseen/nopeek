# Model provenance and release scope

**NoPeek 1.0 Beta 1 is a source release.** The Git tree and its source archive contain no model weights, model manifests, compiled inference bundles or training data. GitHub Actions tests a local build without uploading the result.

## Sensitive image detection

[NSFWJS 4.4.0](https://www.npmjs.com/package/nsfwjs/v/4.4.0) supplies MobileNetV2 and MobileNetV2Mid through npm. The dependency is pinned by version and integrity in package-lock.json. The [project documentation](https://github.com/infinitered/nsfwjs#host-your-own-model) describes the bundled models and self-hosting. The package uses MIT. Its cited [upstream model project](https://github.com/GantMan/nsfw_model/blob/master/LICENSE.md) also specifies MIT by default, with exceptions for separately licensed third-party material.

The published terms support reuse of the bundled definitions with notices retained. Keep the [NSFWJS notice](../extension/THIRD_PARTY.txt) and [upstream notice](../extension/NSFW-MODEL-LICENSE.txt). This assessment does not cover datasets, separately licensed material or substitute models.

## People detection

The [TensorFlow.js models repository](https://github.com/tensorflow/tfjs-models/blob/master/LICENSE) licenses its code under Apache-2.0. The [COCO-SSD loader](https://github.com/tensorflow/tfjs-models/blob/master/coco-ssd/src/index.ts) identifies the hosted default model. NoPeek uses the lite_mobilenet_v2 variant from @tensorflow-models/coco-ssd 2.2.3.

The [model manifest](https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/model.json) and five shards are downloaded directly from Google at build time. [SHA-256 pins](../scripts/people-sha256.json) identify the files. The [model zoo](https://github.com/tensorflow/models/blob/master/research/object_detection/g3doc/tf1_detection_zoo.md) lists SSDLite MobileNet V2. We could not verify a weight-specific redistribution grant for these exact hosted artifacts. Treat binary redistribution as unresolved.

## Maintainer checklist

1. Run the source check in a Git checkout and publish the tracked source tree only.
2. Never attach a built extension directory, store ZIP, model cache or compiled analyzer to this source release.
3. Before a separate binary release, document permission for the precise weight files, preserve upstream notices and provide corresponding source for that build. Revisit these checks whenever changing a model.
