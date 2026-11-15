(function() {
  var p = window.location.pathname;
  var s = window.location.search || '';
  var isGh = window.location.hostname.endsWith('.github.io');
  var m = p.match(/^\/([^\/]+)(\/.*)?$/);
  var repoPrefix = (isGh && m) ? '/' + m[1] : '';
  var subpath = (isGh && m) ? (m[2] || '') : p;

  if (subpath && subpath !== '/' && subpath !== '/index.html') {
    var clean = subpath.replace(/^\/+/, '');
    window.location.replace(repoPrefix + '/#/' + clean + s);
  }
})();
