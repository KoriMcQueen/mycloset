# MyCloset

A phone-first closet app. Everything is stored in the browser (IndexedDB); there is no server.

    npm install
    npm run model    # downloads the background removal model into public/model (57 MB)
    npm run dev
    npm test
    npm run build    # static site in dist/, host it on any HTTPS address

A push to `main` tests, builds and deploys the site to GitHub Pages.

`src/lib` holds the logic (upload queue, background removal, colours, filters, zip backup), `src/screens` the pages, `src/ui` shared parts.

## Import file

A `.zip` with `manifest.json` and photos. Items already in the closet, by `id` or `importRef.key`, are skipped.

    {
      "format": "wardrobe", "version": 1,
      "items": [{ "importRef": { "source": "acloset", "key": "1" }, "category": "top", "subcategory": "polo", "brand": "ZARA", "imageId": "a" }],
      "outfits": [], "logs": [], "trips": [],
      "images": { "a": "images/a.png" }
    }

Photos with a transparent background are used as they are. Others go through background removal.

Background removal is `@imgly/background-removal`, licensed AGPL-3.0: check its terms before publishing this app for others.
