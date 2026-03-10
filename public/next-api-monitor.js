(function () {
  var script = document.currentScript;
  if (!script) return;

  var project = script.getAttribute('data-project') || 'default-project';
  var collector = script.getAttribute('data-collector') || '';
  if (!collector) return;

  var ignorePatterns = [collector, '/_next/', 'chrome-extension://'];

  function shouldIgnore(url) {
    return ignorePatterns.some(function (pattern) {
      return url.indexOf(pattern) !== -1;
    });
  }

  function toPath(url) {
    try {
      var parsed = new URL(url, window.location.origin);
      return parsed.pathname;
    } catch (_error) {
      return url;
    }
  }

  function send(event) {
    var payload = JSON.stringify({ event: event });

    if (navigator.sendBeacon) {
      navigator.sendBeacon(collector, payload);
      return;
    }

    fetch(collector, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true
    }).catch(function () {});
  }

  function buildEvent(params) {
    return {
      id: Math.random().toString(36).slice(2),
      project: project,
      timestamp: Date.now(),
      source: 'browser',
      page: window.location.pathname,
      method: params.method,
      url: params.url,
      path: toPath(params.url),
      status: params.status,
      durationMs: params.durationMs
    };
  }

  var originalFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input.url;
    if (shouldIgnore(url)) {
      return originalFetch.apply(this, arguments);
    }

    var method = (init && init.method) || 'GET';
    var start = performance.now();

    return originalFetch.apply(this, arguments).then(function (response) {
      var duration = performance.now() - start;
      send(
        buildEvent({
          method: method,
          url: url,
          status: response.status,
          durationMs: duration
        })
      );
      return response;
    });
  };

  var open = XMLHttpRequest.prototype.open;
  var sendXhr = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this.__monitorMethod = method || 'GET';
    this.__monitorUrl = url || '';
    return open.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    if (shouldIgnore(this.__monitorUrl || '')) {
      return sendXhr.apply(this, arguments);
    }

    var start = performance.now();
    var xhr = this;
    var finalize = function () {
      xhr.removeEventListener('loadend', finalize);
      var duration = performance.now() - start;
      send(
        buildEvent({
          method: xhr.__monitorMethod || 'GET',
          url: xhr.__monitorUrl || '',
          status: xhr.status || 0,
          durationMs: duration
        })
      );
    };

    this.addEventListener('loadend', finalize);
    return sendXhr.apply(this, arguments);
  };
})();
