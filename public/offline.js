// "Tentar de novo" of offline.html: loads the same address again. A file of
// its own (not an `onclick`), so a Content-Security-Policy without inline
// script never breaks it. Cached by the service worker with the page.
document.getElementById("retry")?.addEventListener("click", () => location.reload());
