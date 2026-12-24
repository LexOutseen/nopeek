# Privacy and permissions

NoPeek classifies images in the browser. It does not send images to a remote classification API. Its content script reads supported images, URLs, labels and surrounding text on permitted sites, including frames. Site rules and keyword checks use this information locally.

An image may be fetched again from its host for a local check or pixelation. These requests omit credentials. The host can still see the request URL, IP address and normal network metadata. Covering content is not a network blocker.

| Permission | Purpose |
| --- | --- |
| All URLs | Inspect supported pages, apply covers and retrieve images across origins |
| storage | Save preferences, site rules, custom covers, keywords, activity counters and Safe Mode PIN verification data |
| favicon | Display the current site icon |
| offscreen | Run local image analysis outside the page |
| contextMenus | Offer image actions from the browser menu |
| sidePanel | Open controls beside a page |

Sharing uses the extension listing link. Support and donation links open external sites. These services have their own policies.

Treat exported backups as private. They can contain site rules, custom words and cover images. They exclude PIN data, activity and active sessions. Uninstalling clears extension storage. Delete exported files separately.

During development npm downloads dependencies and the first build downloads pinned people-detection assets. Those build requests are separate from browsing.
