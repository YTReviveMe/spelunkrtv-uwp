(function () {
  if (location.hostname !== "spelunkr.tv") return;
  var choiceAttribute = "data-spelunkr-xbox-choice";
  var choiceStyle = document.createElement("style");
  choiceStyle.textContent =
    '.leave-card[role="dialog"] button[' + choiceAttribute + '],' +
    '.tv-menu-panel button[' + choiceAttribute + '],' +
    '.stage-dvr-bar button[' + choiceAttribute + '] {' +
    'outline: 4px solid #ffff00 !important;' +
    'outline-offset: 4px !important;' +
    'box-shadow: 0 0 0 8px #141b47 !important;' +
    '}' +
    '.tv-menu-panel button[' + choiceAttribute + '] {' +
    'background: #ffff00 !important;' +
    'color: #101337 !important;' +
    'outline: 3px solid #ffffff !important;' +
    'outline-offset: -3px !important;' +
    'box-shadow: inset 0 0 0 2px #101337 !important;' +
    '}' +
    '.tv-menu-panel button[' + choiceAttribute + '] * {' +
    'color: #101337 !important;' +
    '}';
  if (document.documentElement) document.documentElement.appendChild(choiceStyle);
  else document.addEventListener("DOMContentLoaded", function () {
    document.documentElement.appendChild(choiceStyle);
  }, { once: true });

  function leaveButtons() {
    var dialog = document.querySelector('.leave-card[role="dialog"]');
    return dialog && {
      stay: dialog.querySelector('.leave-card-stay'),
      leave: dialog.querySelector('.leave-card-leave')
    };
  }

  function markLeaveChoice() {
    var buttons = leaveButtons();
    if (!buttons) return;
    if (buttons.stay) buttons.stay.removeAttribute(choiceAttribute);
    if (buttons.leave) buttons.leave.removeAttribute(choiceAttribute);
    if (document.activeElement === buttons.stay || document.activeElement === buttons.leave)
      document.activeElement.setAttribute(choiceAttribute, "");
  }

  function markMenuChoice() {
    var panel = document.querySelector('.tv-menu-panel');
    if (!panel) return;
    var choices = panel.querySelectorAll('button');
    for (var i = 0; i < choices.length; i++)
      choices[i].removeAttribute(choiceAttribute);
    var focused = document.activeElement;
    if (focused && panel.contains(focused) && focused.matches('button'))
      focused.setAttribute(choiceAttribute, '');
  }

  function menuButtons(panel) {
    var all = panel.querySelectorAll('button');
    var visible = [];
    for (var i = 0; i < all.length; i++) {
      var rect = all[i].getBoundingClientRect();
      if (!all[i].disabled && rect.width > 0 && rect.height > 0)
        visible.push(all[i]);
    }
    return visible;
  }

  function syncMenuFocus() {
    var panel = document.querySelector('.tv-menu-panel');
    if (!panel) return;
    var focused = document.activeElement;
    if (!focused || !panel.contains(focused)) {
      var first = menuButtons(panel)[0];
      if (first) {
        first.setAttribute('data-remote-ring', '');
        first.focus();
      }
    }
    markMenuChoice();
  }

  function markControlsChoice() {
    var bar = document.querySelector('.stage-dvr-bar');
    if (!bar) return;
    var choices = bar.querySelectorAll('button');
    for (var i = 0; i < choices.length; i++)
      choices[i].removeAttribute(choiceAttribute);
    var focused = document.activeElement;
    if (focused && bar.contains(focused) && focused.matches('button'))
      focused.setAttribute(choiceAttribute, '');
  }

  function stationButtons(bar) {
    var all = bar.querySelectorAll('button');
    var visible = [];
    for (var i = 0; i < all.length; i++) {
      var button = all[i];
      if (button.disabled || button.closest('.tv-menu-panel')) continue;
      var rect = button.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) visible.push(button);
    }
    visible.sort(function (a, b) {
      var ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      return (ar.left + ar.right - br.left - br.right) ||
        (ar.top + ar.bottom - br.top - br.bottom);
    });
    return visible;
  }

  document.addEventListener("focusin", function () {
    markLeaveChoice();
    markMenuChoice();
    markControlsChoice();
  }, true);
  var realKeyAt = Object.create(null);
  document.addEventListener("keydown", function (event) {
    if (event.isTrusted) realKeyAt[event.key] = performance.now();
  }, true);
  document.addEventListener("keydown", function (event) {
    if (!event.isTrusted || !/^(ArrowLeft|ArrowRight|Enter| |Spacebar)$/.test(event.key))
      return;
    var bar = document.querySelector('.stage--watch .stage-dvr-bar');
    if (!bar || !bar.contains(document.activeElement)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener("keydown", function (event) {
    if (!event.isTrusted || !/^(ArrowUp|ArrowDown|Enter| |Spacebar)$/.test(event.key))
      return;
    var panel = document.querySelector('.tv-menu-panel');
    if (!panel || !panel.contains(document.activeElement)) return;
    if (panel.getAttribute('data-page') === 'info' &&
        (event.key === 'ArrowUp' || event.key === 'ArrowDown')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  window.__spelunkrXboxKey = function (key) {
    var buttons = leaveButtons();
    if (buttons && /^Arrow(Left|Right|Up|Down)$/.test(key)) {
      var selected = key === "ArrowRight" || key === "ArrowDown" ? buttons.leave : buttons.stay;
      if (selected) {
        selected.focus();
        markLeaveChoice();
      }
      return;
    }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      var menuPanel = document.querySelector('.tv-menu-panel');
      if (menuPanel && menuPanel.getAttribute('data-page') !== 'info') {
        var menuChoices = menuButtons(menuPanel);
        if (menuChoices.length) {
          var menuIndex = menuChoices.indexOf(document.activeElement);
          var menuNext = menuIndex < 0 ? 0 : Math.max(0,
            Math.min(menuChoices.length - 1, menuIndex +
              (key === 'ArrowDown' ? 1 : -1)));
          menuChoices[menuNext].setAttribute('data-remote-ring', '');
          menuChoices[menuNext].focus();
          markMenuChoice();
          return;
        }
      }
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      var bar = document.querySelector('.stage--watch .stage-dvr-bar');
      var focused = document.activeElement;
      var panel = document.querySelector('.tv-menu-panel');
      if (bar && focused && bar.contains(focused) &&
          !(panel && panel.contains(focused))) {
        var choices = stationButtons(bar);
        var index = choices.indexOf(focused);
        if (index >= 0) {
          var next = Math.max(0, Math.min(choices.length - 1,
            index + (key === 'ArrowRight' ? 1 : -1)));
          choices[next].setAttribute('data-remote-ring', '');
          choices[next].focus();
          markControlsChoice();
          return;
        }
      }
    }
    setTimeout(function () {
      if (performance.now() - (realKeyAt[key] || -1000) < 160) return;
      var target = document.activeElement || document.body;
      var event = new KeyboardEvent("keydown", {
        key: key, code: key, bubbles: true, cancelable: true
      });
      target.dispatchEvent(event);
      if (key === "Enter" && !event.defaultPrevented && target.isConnected &&
          target.matches('button, a[href], [role="button"]')) {
        target.click();
      }
    }, 70);
  };

  window.__spelunkrXboxSelect = function () {
    var buttons = leaveButtons();
    if (buttons) {
      var focused = document.activeElement;
      if (focused === buttons.leave)
        return 'leave';
      if (buttons.stay) {
        buttons.stay.click();
        return 'stay';
      }
    }
    var focused = document.activeElement;
    var panel = document.querySelector('.tv-menu-panel');
    var bar = document.querySelector('.stage--watch .stage-dvr-bar');
    if (focused && focused.matches('button') &&
        ((panel && panel.contains(focused)) || (bar && bar.contains(focused)))) {
      if (focused.id === 'stage-key-menu-tv') {
        window.__spelunkrXboxMenu();
        return 'control';
      }
      focused.click();
      if (panel && panel.contains(focused)) {
        setTimeout(syncMenuFocus, 0);
        setTimeout(syncMenuFocus, 50);
      }
      return 'control';
    }
    window.__spelunkrXboxKey('Enter');
    return 'key';
  };

  window.__spelunkrXboxMenu = function () {
    if (leaveButtons()) return false;
    var button = document.getElementById("stage-key-menu-tv");
    if (!button) return false;
    button.setAttribute("data-remote-ring", "");
    button.focus();
    button.click();
    setTimeout(syncMenuFocus, 0);
    setTimeout(syncMenuFocus, 50);
    return true;
  };

  function sendSiteRemoteKey(key) {
    var target = document.body || document.documentElement;
    if (!target) return false;
    target.dispatchEvent(new KeyboardEvent('keydown', {
      key: key, code: key, bubbles: true, cancelable: true
    }));
    return true;
  }

  window.__spelunkrXboxLast = function () {
    return sendSiteRemoteKey('MediaLast');
  };
})();
