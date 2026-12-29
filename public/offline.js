// offline.html loads the same address again: on "Tentar de novo", and by itself
// when the connection comes back, as the app does (app-error.tsx). A file of
// its own (not an `onclick`), so a Content-Security-Policy without inline
// script never breaks it. Cached by the service worker with the page.
const retry = () => location.reload();
document.getElementById("retry")?.addEventListener("click", retry);
window.addEventListener("online", retry);
