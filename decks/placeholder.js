(function () {
  var embedded = false;
  try {
    embedded = Boolean(window.parent && window.parent !== window);
  } catch (err) {
    embedded = false;
  }

  if (embedded) {
    document.documentElement.classList.add('is-embedded');
  }

  function closeOrBack() {
    if (embedded) {
      try {
        window.parent.postMessage({ type: 'cg-deck-close' }, location.origin);
      } catch (err) {
        // Ignore cross-origin or file:// postMessage errors.
      }
      return;
    }
    if (window.history.length > 1) {
      window.history.back();
    }
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeOrBack();
    }
  });

  var backBtn = document.getElementById('ph-back');
  if (backBtn) {
    backBtn.addEventListener('click', function () {
      closeOrBack();
    });
  }
})();
