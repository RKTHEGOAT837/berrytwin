// Used only in the copy of the server that is published on GitHub Pages (site/server/):
// that copy runs inside the loader, which hands it the real Netlify Blobs client.
export const getStore = (...a) => globalThis.__btBlobs.getStore(...a);
