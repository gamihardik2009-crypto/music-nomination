# Good Songs Are Therapy

[Live demo](https://gamihardik2009-crypto.github.io/music-nomination/)

Tinsley’s GSAT campaign pairs a satirical nomination form with a personalized listening certificate. The site uses static HTML, CSS, JavaScript and local assets. The version before PDF downloads is preserved separately in `/home/gami/music-nomination-v5`.

## Local preview

Run the following from the active directory if the preview service is stopped.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

- [Nomination form](http://127.0.0.1:4173/)
- [Sample certificate](http://127.0.0.1:4173/certificate.html?nomination=sample)
- [Pre-release review](http://127.0.0.1:4173/?release=before)
- [Post-release review](http://127.0.0.1:4173/?release=after)
- [Pre-release sample](http://127.0.0.1:4173/certificate.html?nomination=sample&release=before)
- [Post-release sample](http://127.0.0.1:4173/certificate.html?nomination=sample&release=after)

To stop the existing temporary preview service, run `systemctl --user stop music-nomination-v3`.

## Sharing

Enter the name, choose an improvement and select **Generate Nomination**. Review the result, edit it or start again. Editing generates a new link. Previously copied links still work. **Open certificate** pauses the sender’s preview. **Share nomination** opens the native sharing menu where supported. **Copy link** and **Show full link** provide alternatives.

The complete URL, including the fragment beginning with `#note=`, carries the name and chosen area. Anyone with it can read the details. No email is collected. New nominations do not write to local storage. The site can read earlier V3 links with a sender and message, and older browser-only nominations where the saved data still exists.

**Share the song** shares the general campaign homepage and offers a 1080 × 1920 JPEG download. Both omit personal nomination details.

## Certificate PDF

Select **Download PDF** after generating a nomination or **Download certificate (PDF)** below the shared certificate. Both save a single landscape A4 page with the nomination, song credit and disclaimer. The audio player stays on the website. Anyone with the PDF can read the nomination.

The browser loads `certificate-pdf.js`, the PDF library, the paper artwork and print fonts on demand. The nomination stays on the device during export. Serve the site over HTTP or HTTPS so the browser can load the module and its assets. When editing the certificate wording, check the text in `certificate-pdf.js` alongside `certificate.html`.

## Preparing the release

The current recording is the instrumental placeholder “Room for the Light” by the fictional June Vesper. Replace it before publishing. Use `release.js` to configure both players.

| Setting | Purpose |
| --- | --- |
| `title`, `artist` | Displayed track and artist. Check the static campaign artwork and metadata separately if these change. |
| `audio`, `audioDescription` | Path to the approved audio and a matching accessible description. Include a text equivalent for a vocal excerpt. |
| `releaseAt` | ISO 8601 date and time with zone, such as `2027-01-01T00:00:00-05:00`. Blank keeps the pre-release phase. |
| `preSaveUrl`, `streamUrl` | Official HTTPS destinations. The current action is hidden until its destination is configured. |
| `demo` | Enables the review parameters above, which display a pending notice for missing destinations. Set to `false` for launch. |

The switch uses the browser clock. Certificates check the current phase when opened, including nominations created before release. Review parameters apply only to the page being viewed.

For cross-device sharing, publish the active site on a reachable HTTPS host. Replace the `og:image` path in both HTML files with the full public HTTPS URL of `assets/gsat-social.jpg` for social crawlers. Verify that a link copied through a real messaging app opens on a different device. Check the generic social preview, the two playback buttons, the release destinations, and the story card download. Localhost links only work on the machine running the preview.

## Optional measurement

The document emits `gsat:action` events with only an action, page and release phase. These cover generation, editing, copying, successful share API calls, certificate opens, playback starts and finishes, release clicks, story downloads and certificate download requests. No analytics provider is installed and no event data is transmitted. Avoid sending URLs, nomination IDs or user-entered data to a provider. Actual saves and streams require platform reporting.

## Credits

The ruled fields and ornamental border drew on the [original design references](https://www.pinterest.com/withloveolivia/gsat-web-buildout/). The earlier vinyl photograph is by [Dan Cristian Pădureț](https://www.pexels.com/photo/center-hole-on-a-vinyl-record-10012893/). Local font licenses are in `assets/fonts/`.

PDF downloads use the standalone browser build of [PDFKit 0.21.0](https://www.npmjs.com/package/pdfkit/v/0.21.0), minified with Terser. Its MIT license is in `assets/vendor/pdfkit-LICENSE.txt`. The TrueType files in `assets/fonts/pdf/` were converted from the site's web fonts. GSAT Mono is the converted IBM Plex Mono Medium font and is covered by `assets/fonts/ibmplexmono-OFL.txt`.
