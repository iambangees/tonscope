/* TONScope icon registry — custom SVG icons, zero emoji UI (UMD).
   Bangees icon system: 24px grid, 1.8 stroke, rounded caps/joins,
   currentColor. Same system as the hub + CutLab v2, copied in so this
   project stays self-contained. Brand mark (telegram) is a filled path. */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.TonIcons = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var F = ' fill="currentColor" stroke="none"';
  var ICONS = {
    /* brand: telescope (matches hub TONScope mark) */
    telescope: '<path d="m13.8 4.2 5 5-8.6 4.4-3.4-3.4Z"/><path d="m13.8 4.2 1.6-1.6a1.4 1.4 0 0 1 2 0l3.2 3.2a1.4 1.4 0 0 1 0 2l-1.8 1.4"/><path d="m10.5 11.5-2.8 2.8"/><path d="M8.6 13.4 5 20.5M10.8 15.6l1.2 5.2M7.4 18h6"/><path d="M3.6 5.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6Z"/>',
    telegram: '<path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"' + F + '/>',

    /* tabs */
    chart: '<path d="M4 20.5h16.5"/><path d="M6.5 20.5v-6M11 20.5V9.5M15.5 20.5v-9M20 20.5V5" stroke-width="2.4"/><path d="m5.5 8.5 4.5-3 4 2.5L19 4"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/><circle cx="12" cy="12" r="1" ' + F + '/>',
    atSign: '<circle cx="12" cy="12" r="4"/><path d="M16 12v1.6a2.4 2.4 0 0 0 4.8 0V12a8.8 8.8 0 1 0-3.6 7.1"/>',
    wrench: '<path d="M14.7 6.3a4.3 4.3 0 0 1 5.7-4.1l-2.9 2.9.8 2.7 2.7.8a4.3 4.3 0 0 1-5.7 3.4L7 20.5a2 2 0 0 1-2.8-2.8l8.5-8.3a4.3 4.3 0 0 1 2-3.1Z"/>',
    book: '<path d="M5 3.8h13.5V20H5.6A1.6 1.6 0 0 1 4 18.4V5.4A1.6 1.6 0 0 1 5 3.8Z"/><path d="M4 18.4A1.6 1.6 0 0 1 5.6 16.8h12.9"/><path d="M8.5 8h6.5M8.5 11.5h4.5"/>',

    /* card headings */
    gauge: '<path d="M4.5 19a9 9 0 1 1 15 0"/><path d="m12 15.5 4.2-5.2"/><circle cx="12" cy="15.5" r="1.3"' + F + '/><path d="M4.8 15.5H7M17 15.5h2.2M12 7.2V9.4"/>',
    coins: '<circle cx="9" cy="9" r="5.6"/><path d="M14.8 5.2a5.6 5.6 0 1 1-9.6 9.6"/><path d="M9 6.4v5.2M7.4 7.8h3.2M7.4 10.2h3.2"/>',
    eye: '<path d="M2.5 12S6 5.2 12 5.2 21.5 12 21.5 12 18 18.8 12 18.8 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="1"' + F + '/>',
    gem: '<path d="M7 4h10l3.5 5L12 20 3.5 9Z"/><path d="M3.5 9h17M12 20 8.5 9 12 4l3.5 5L12 20"/>',
    wand: '<path d="m5 19 9.5-9.5"/><path d="M15.5 3.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9Z"/><path d="M20.5 12.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5Z"/><path d="M5.5 5.5l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4Z"/>',
    scanSearch: '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m20.6 20.6-4.9-4.9"/><path d="M7.6 8.6h6.4M7.6 11.4h4.4M7.6 14.2h5.4"/>',
    swap: '<path d="M4 7.5h13M14 4l3.5 3.5L14 11"/><path d="M20 16.5H7M10 13l-3.5 3.5L10 20"/>',
    nano: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="3.4"/><path d="M12 3.4v3M12 17.6v3M3.4 12h3M17.6 12h3"/>',
    link: '<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 1 0-6.4-6.4l-1.5 1.5"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 1 0 6.4 6.4l1.5-1.5"/>',
    code: '<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5"/><path d="m13.6 4-3.2 16"/>',
    shieldCheck: '<path d="M12 3.2 5 5.8v5.4c0 4.5 3 7.7 7 9.6 4-1.9 7-5.1 7-9.6V5.8Z"/><path d="m9 11.8 2.2 2.2 3.8-4.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.8h.01" stroke-width="2.6"/>',
    layers: '<path d="m12 3.8 9 4.7-9 4.7-9-4.7Z"/><path d="m3.6 12.8 8.4 4.4 8.4-4.4"/><path d="m3.6 16.8 8.4 4.4 8.4-4.4"/>',

    /* actions + states */
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20.5 3.5v4.5H16"/>',
    search: '<circle cx="11" cy="11" r="6.8"/><path d="m20.6 20.6-4.7-4.7"/>',
    sparkles: '<path d="M11 4.5 12.3 9 16.8 10.3 12.3 11.6 11 16.1 9.7 11.6 5.2 10.3 9.7 9Z"/><path d="M18.4 14.8l.8 2.7 2.7.8-2.7.8-.8 2.7-.8-2.7-2.7-.8 2.7-.8Z"/><path d="M5.4 15.6l.6 2 2 .6-2 .6-.6 2-.6-2-2-.6 2-.6Z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5"/>',
    check: '<path d="m4.5 12.6 5 5L19.5 6.8"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    arrowUpRight: '<path d="M6.5 17.5 17.5 6.5"/><path d="M8.5 6.5h9v9"/>',
    arrowRight: '<path d="M4 12h15M13.5 6l6 6-6 6"/>',
    chevronDown: '<path d="m5.5 9.5 6.5 6.5 6.5-6.5"/>',
    star: '<path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8Z"/>',
    trendUp: '<path d="m3.5 17 6-6 3.5 3.5L20.5 7"/><path d="M14.5 7h6v6"/>',
    trendDown: '<path d="m3.5 7 6 6 3.5-3.5 7.5 7.5"/><path d="M14.5 17h6v-6"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4"/><path d="M12 17.2h.01" stroke-width="2.6"/>',
    inbox: '<path d="M4 13.5 6.2 5.4A2 2 0 0 1 8.1 4h7.8a2 2 0 0 1 1.9 1.4L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M4 13.5h5l1.2 2h3.6l1.2-2h5"/>',
    hash: '<path d="M9.5 3.8 7.8 20.2M16.2 3.8l-1.7 16.4M4 9h17M3 15h17"/>'
  };

  function icon(name, size, cls) {
    var body = ICONS[name];
    if (!body) return "";
    var s = size || 20;
    return '<svg class="ic' + (cls ? " " + cls : "") + '" width="' + s +
      '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body + "</svg>";
  }

  /* Hydrate static placeholders: <span data-icon="chart" data-size="18"></span> */
  function hydrate(scope) {
    var els = (scope || document).querySelectorAll("[data-icon]");
    for (var i = 0; i < els.length; i++) {
      els[i].innerHTML = icon(els[i].getAttribute("data-icon"),
        parseInt(els[i].getAttribute("data-size"), 10) || 20);
    }
  }

  return { ICONS: ICONS, icon: icon, hydrate: hydrate };
});
