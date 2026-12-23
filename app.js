// The app lives at rc/. This file is here for a page of the old build (13.6.0-rc.3) that a browser still has in its cache:
// that page asks for app.js, and the old one rewrote the song both addresses share, dropping what it did not know.
location.replace('rc/' + location.search + location.hash);
