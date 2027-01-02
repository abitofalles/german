// Minimal hash router. No page reloads - the app shell renders once, views swap below it.

let currentHandler = null;

const routes = [];

/** pattern like '/module/:id/lesson' */
export function route(pattern, handler) {
  const paramNames = [];
  const regex = new RegExp(
    '^' +
      pattern
        .split('/')
        .map((seg) => {
          if (seg.startsWith(':')) {
            paramNames.push(seg.slice(1));
            return '([^/]+)';
          }
          return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        })
        .join('/') +
      '$'
  );
  routes.push({ regex, paramNames, handler });
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, query] = raw.split('?');
  const params = new URLSearchParams(query || '');
  return { path: path || '/', params };
}

// Anonymous page views for Umami (cookieless). The app uses #hash screens, which Umami
// would not count on its own, so each screen is sent as /german/#/path (no query string).
let pendingView = null;
function trackView(path) {
  const url = `${location.pathname}#${path}`;
  const send = (u) => {
    try {
      window.umami.track((props) => ({ ...props, url: u }));
    } catch {
      /* statistics blocked: ignore */
    }
  };
  if (window.umami) send(url);
  else pendingView = url;
  window.__umamiReady = () => {
    if (pendingView) send(pendingView);
    pendingView = null;
  };
}

async function dispatch() {
  const { path, params } = parseHash();
  trackView(path);
  for (const r of routes) {
    const m = path.match(r.regex);
    if (m) {
      const routeParams = {};
      r.paramNames.forEach((name, i) => (routeParams[name] = decodeURIComponent(m[i + 1])));
      currentHandler = r.handler;
      await r.handler({ ...routeParams, query: params });
      window.scrollTo(0, 0); // every route starts at the top — footer links otherwise land mid-scroll
      return;
    }
  }
  console.warn('No route matched:', path);
}

/** path === '' navigates to the bare root (no hash at all) - used for "home". */
export function navigate(path) {
  const targetHash = path ? `#${path}` : '';
  if (location.hash === targetHash) {
    dispatch();
    return;
  }
  if (path === '') {
    // location.hash = '' leaves a dangling "#" in the address bar in Chrome once a
    // hash has existed - pushState is the only way to get a genuinely bare URL back.
    history.pushState(null, '', location.pathname + location.search);
    dispatch();
  } else {
    location.hash = path;
  }
}

export function startRouter() {
  window.addEventListener('hashchange', dispatch);
  dispatch();
}

export function currentPath() {
  return parseHash().path;
}
