(function () {
  if (location.hostname !== 'spelunkr.tv') return;

  const src = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
  const currentSrc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentSrc');
  const setAttribute = Element.prototype.setAttribute;
  const getAttribute = Element.prototype.getAttribute;
  const storage = new Map();
  const assigned = new WeakMap();

  function storageRoot(item) {
    if (storage.has(item)) return storage.get(item);

    let root = null;
    try {
      const request = new XMLHttpRequest();
      request.open('GET', 'https://archive.org/metadata/' + encodeURIComponent(item), false);
      request.send();
      if (request.status === 200) {
        const metadata = JSON.parse(request.responseText);
        const alternate = metadata.alternate_locations?.servers?.[0];
        const host = alternate?.server || metadata.server || metadata.d1;
        const directory = alternate?.dir || metadata.dir;
        if (host && directory) root = 'https://' + host + directory.replace(/\/$/, '') + '/';
      }
    } catch (_) { }

    storage.set(item, root);
    return root;
  }

  function mediaUrl(value) {
    let url;
    try { url = new URL(value, document.baseURI); }
    catch (_) { return value; }

    if (url.hostname !== 'archive.org' || !url.pathname.startsWith('/download/'))
      return value;

    const path = url.pathname.slice('/download/'.length);
    const separator = path.indexOf('/');
    if (separator < 1 || separator === path.length - 1) return value;

    const root = storageRoot(decodeURIComponent(path.slice(0, separator)));
    return root ? root + path.slice(separator + 1) + url.search + url.hash : value;
  }

  function storeSource(video, value, write) {
    const requested = String(value);
    const resolved = mediaUrl(requested);
    if (resolved === requested) assigned.delete(video);
    else assigned.set(video, { requested, resolved: new URL(resolved, document.baseURI).href });
    write(resolved);
  }

  function siteSource(video, value) {
    const entry = assigned.get(video);
    return entry && value === entry.resolved ? entry.requested : value;
  }

  Object.defineProperty(HTMLVideoElement.prototype, 'src', {
    configurable: true,
    enumerable: src.enumerable,
    get() { return siteSource(this, src.get.call(this)); },
    set(value) { storeSource(this, value, url => src.set.call(this, url)); }
  });

  Object.defineProperty(HTMLVideoElement.prototype, 'currentSrc', {
    configurable: true,
    enumerable: currentSrc.enumerable,
    get() { return siteSource(this, currentSrc.get.call(this)); }
  });

  HTMLVideoElement.prototype.setAttribute = function (name, value) {
    if (String(name).toLowerCase() !== 'src')
      return setAttribute.call(this, name, value);
    storeSource(this, value, url => setAttribute.call(this, name, url));
  };

  HTMLVideoElement.prototype.getAttribute = function (name) {
    const value = getAttribute.call(this, name);
    return String(name).toLowerCase() === 'src' ? siteSource(this, value) : value;
  };
})();
