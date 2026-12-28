/* Every icon, 24 by 24. "a" is the main shape, "b" the lighter one, "s" a line. */
(function () {
  var I = {
    soot: '<path class="b" d="M3 17c3-4 15-4 18 0v3H3z"/><circle cx="7" cy="6" r="2"/><circle cx="13" cy="9" r="1.5"/><circle cx="17" cy="5" r="2.2"/><circle cx="10" cy="13" r="1.2"/><circle cx="16.500" cy="13" r="1.600"/>',
    vent: '<path d="M2 21 9 13h6l7 8z"/><path class="s" d="M10 10c-3-3 2-4 0-7M14 10c-3-3 2-4 0-7"/>',
    glass: '<path class="b" d="M4 20v-8a8 8 0 0 1 16 0v8z"/><path class="s" d="M4 20v-8a8 8 0 0 1 16 0v8zM12 4v16M4 13h16"/>',
    mirror: '<ellipse class="b" cx="11" cy="11" rx="9" ry="5" transform="rotate(-35 11 11)"/><ellipse class="s" cx="11" cy="11" rx="9" ry="5" transform="rotate(-35 11 11)"/><path class="s" d="m14 15 4 6M20 3l-3 2M22 8l-3 0"/>',
    drill: '<path d="M7 3h10v5H7z"/><path class="b" d="M8 9h8l-1 5H9z"/><path d="M9 15h6l-3 7z"/>',
    sun: '<circle cx="12" cy="12" r="5"/><path class="s" d="M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2 2M17.400 17.400l2 2M4.600 19.400l2-2M17.400 6.600l2-2"/>',
    ice: '<path class="b" d="m12 2 8 5v10l-8 5-8-5V7z"/><path class="s" d="m12 2-2 7 4 3-3 4 1 6"/>',
    algae: '<path class="b" d="M6 11h12v7a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z"/><path class="s" d="M6 3v15a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V3M4 3h4M16 3h4"/><circle cx="10" cy="15" r="1.500"/><circle cx="14" cy="13" r="1.200"/><circle cx="12.500" cy="7" r="1.300"/>',
    kiln: '<path class="b" d="M4 21V11a8 8 0 0 1 16 0v10z"/><path d="M8 21v-5a4 4 0 0 1 8 0v5z"/><path class="s" d="M12 3V1"/>',
    forge: '<path class="b" d="M3 13h8v8H3zM13 9h8v12h-8z"/><path class="s" d="M4 9c0-4 5-1 5-5M15 6c0-4 5-1 5-5"/><path d="M5 16h4v2H5zM15 12h4v2h-4zM15 16h4v2h-4z"/>',
    comet: '<circle cx="7" cy="17" r="5"/><path class="s" d="m12 12 9-9M13 17l7-5M7 11l5-7"/>',
    sky: '<path class="b" d="M6 12a4 4 0 0 1 1-7.900A5 5 0 0 1 16.500 5 3.500 3.500 0 0 1 18 12z"/><path d="M9 14h6l2 8H7z"/>',
    lichen: '<path class="b" d="M4 15c-2-4 2-7 4-6 1-4 7-4 8-1 4-1 6 4 4 7-1 4-6 3-8 4-3 1-7 0-8-4z"/><circle cx="9" cy="13" r="1.800"/><circle cx="14" cy="11.500" r="2.200"/><circle cx="14.500" cy="16" r="1.200"/>',
    moss: '<path d="M2 20c0-5 4-6 6-5 1-4 7-4 8 0 3-1 6 1 6 5z"/><path class="s" d="M7 14v-4M12 11V6M17 14v-3"/><circle cx="7" cy="9" r="1.200"/><circle cx="12" cy="5" r="1.200"/><circle cx="17" cy="10" r="1.200"/>',
    grass: '<path class="s" d="M12 21C12 13 11 8 9 3M12 21c0-6-3-9-7-11M12 21c0-7 2-11 5-15M12 21c1-5 3-7 7-8"/>',
    fern: '<path class="s" d="M8 22C8 12 10 5 17 3M8.500 16l-5-2M8.500 16l6 0M9.500 11.500 5 9M9.500 11.500l6 .5M12 7.500 8.500 5M12 7.500l5 .5"/>',
    flower: '<path class="s" d="M12 13v9M12 19c3 0 5-1 6-4"/><circle class="b" cx="12" cy="4" r="3"/><circle class="b" cx="16" cy="7" r="3"/><circle class="b" cx="14.500" cy="11.500" r="3"/><circle class="b" cx="9.500" cy="11.500" r="3"/><circle class="b" cx="8" cy="7" r="3"/><circle cx="12" cy="8" r="2.400"/>',
    pine: '<path d="M11 17h2v5h-2z"/><path class="b" d="m12 1 5 8h-2l4 5h-2l3 4H4l3-4H5l4-5H7z"/>',
    oak: '<path d="M10 13h4l1.500 9h-7z"/><path class="b" d="M6 14a4.500 4.500 0 0 1-1-8.500 5 5 0 0 1 8.500-3A4.500 4.500 0 0 1 20 7a4 4 0 0 1-2 7z"/>',
    bloom: '<ellipse cx="12" cy="6" rx="3" ry="4.500"/><ellipse cx="12" cy="6" rx="3" ry="4.500" transform="rotate(72 12 12)"/><ellipse cx="12" cy="6" rx="3" ry="4.500" transform="rotate(144 12 12)"/><ellipse cx="12" cy="6" rx="3" ry="4.500" transform="rotate(216 12 12)"/><ellipse cx="12" cy="6" rx="3" ry="4.500" transform="rotate(288 12 12)"/><circle cx="12" cy="12" r="2.500" fill="#7A3414"/>',
    worlds: '<circle cx="12" cy="12" r="5.500"/><path class="s" d="M17 8c4-1 6 0 5 2-1 3-7 6-13 7-5 1-8 0-7-2 .5-1.500 2-2.500 4-3.500"/>',
    gear: '<path class="s" d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle class="s" cx="16" cy="7" r="2.500"/><circle class="s" cx="8" cy="17" r="2.500"/>',
    star: '<path d="M12 1.500c1 6 3.500 8.500 9.500 9.500-6 1-8.500 3.500-9.500 11.500-1-8-3.500-10.500-9.500-11.500 6-1 8.500-3.500 9.500-9.500z"/>',
    hand: '<path d="M8 12V5a1.500 1.500 0 0 1 3 0v5l6 1.500a3 3 0 0 1 2 3.500l-1 4a4 4 0 0 1-4 3h-2a5 5 0 0 1-4-2l-4-5.500a1.500 1.500 0 0 1 2.500-1.500z"/>',
    x: '<path class="s" d="M5 5l14 14M19 5 5 19"/>'
  };
  document.getElementById('icons').innerHTML = '<svg>' + Object.keys(I).map(function (k) { return '<symbol id="i-' + k + '" viewBox="0 0 24 24">' + I[k] + '</symbol>'; }).join('') + '</svg>';
})();
