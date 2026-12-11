/* John Brown edition: marginal notes and full-text cross-references.
   The chapter text is static; cited passages are read from the site's KJV USFM
   files on demand and cached for the session. */
(function () {
  "use strict";

  var dataEl = document.getElementById("jb-notes-data");
  var pop = document.getElementById("jb-pop");
  if (!dataEl || !pop || typeof JB_BOOK_FILES === "undefined") return;

  var notes;
  try {
    notes = JSON.parse(dataEl.textContent);
  } catch (err) {
    console.error("Could not parse John Brown notes", err);
    return;
  }

  var KIND = {
    ref: "Marginal reference",
    note: "Explanatory note",
    reading: "Hebrew reading",
    marginal: "Marginal notes",
  };

  var markers = Array.prototype.slice.call(document.querySelectorAll(".jb-note"));
  var pageBook =
    (document.getElementById("bibleContent") || {}).dataset &&
    document.getElementById("bibleContent").dataset.book
      ? document.getElementById("bibleContent").dataset.book
      : "Genesis";

  var active = null;
  var pinned = false;
  var hideTimer = null;
  var raf = 0;
  var renderToken = 0;
  var bookCache = new Map();

  /* ---------- USFM ---------- */

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[ch];
    });
  }

  function fixMojibake(value) {
    return String(value)
      .replace(/â€™/g, "’")
      .replace(/â€˜/g, "‘")
      .replace(/â€œ/g, "“")
      .replace(/â€\u009d/g, "”")
      .replace(/â€“/g, "–")
      .replace(/â€”/g, "—")
      .replace(/Â/g, "");
  }

  function stripUsfmMarkers(value) {
    return String(value)
      .replace(/\|[a-z0-9-]+="[^"]*"/gi, "")
      .replace(/\\\+?[a-z0-9]+\*?/gi, "");
  }

  function cleanUsfm(value) {
    var cleaned = String(value)
      .replace(/\\f\s[\s\S]*?\\f\*/g, "")
      .replace(/\\x\s[\s\S]*?\\x\*/g, "")
      .replace(/\\\+?add\s*([\s\S]*?)\\\+?add\*/g, function (_, inner) {
        return "\u0001" + inner + "\u0001";
      });
    cleaned = fixMojibake(stripUsfmMarkers(cleaned)).replace(/¶/g, "");
    return cleaned.replace(/\s+/g, " ").trim();
  }

  function verseHTML(value) {
    return String(value)
      .split("\u0001")
      .map(function (part, index) {
        var safe = escapeHTML(part);
        return index % 2 === 1
          ? '<em class="supplied">' + safe + "</em>"
          : safe;
      })
      .join("");
  }

  function parseBook(text) {
    var chapters = {};
    var chapter = null;
    var verse = null;
    text.split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;

      var chapterMatch = line.match(/^\\c\s+(\d+)/);
      if (chapterMatch) {
        chapter = parseInt(chapterMatch[1], 10);
        chapters[chapter] = {};
        verse = null;
        return;
      }
      if (chapter == null) return;

      var verseMatch = line.match(/^\\v\s+(\d+)\s*(.*)/);
      if (verseMatch) {
        verse = parseInt(verseMatch[1], 10);
        chapters[chapter][verse] = verseMatch[2] || "";
        return;
      }
      if (verse == null) return;

      var cont = line.match(
        /^\\(?:q\d*|m|mi|pc|pm|p|pr|cls|li\d*|pi\d*|w|wj|qt|qs|nd)\s+(.*)/
      );
      if (cont) {
        chapters[chapter][verse] += " " + cont[1];
      } else if (!line.startsWith("\\")) {
        chapters[chapter][verse] += " " + line;
      }
    });
    return chapters;
  }

  function loadBook(code) {
    if (!bookCache.has(code)) {
      var promise = (async function () {
        var file = JB_BOOK_FILES[code];
        if (!file) throw new Error("No USFM file for " + code);
        var response = await fetch("/bible/data/usfm/" + file);
        if (!response.ok) throw new Error("Could not load " + file);
        return parseBook(await response.text());
      })();
      promise.catch(function () {
        bookCache.delete(code);
      });
      bookCache.set(code, promise);
    }
    return bookCache.get(code);
  }

  /* ---------- popover ---------- */

  function clearHide() {
    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function markerVerse(btn) {
    var verse = btn.closest(".verse");
    return {
      chapter: verse ? parseInt(verse.getAttribute("data-chapter"), 10) || 39 : 39,
      verse: verse ? parseInt(verse.getAttribute("data-verse"), 10) || 1 : 1,
    };
  }

  function makeHead(note, btn) {
    var ref = markerVerse(btn);
    var head = document.createElement("div");
    head.className = "jb-pop__head";

    var key = document.createElement("span");
    key.className = "jb-pop__key";
    if (/^\d+$/.test(note.marker)) key.className += " jb-pop__key--num";
    key.textContent = note.marker;

    var copy = document.createElement("div");
    var cite = document.createElement("p");
    cite.className = "jb-pop__cite";
    cite.textContent = pageBook + " " + ref.chapter + " · verse " + ref.verse;
    var kind = document.createElement("p");
    kind.className = "jb-pop__kind";
    kind.textContent = KIND[note.kind] || "Marginal note";
    copy.appendChild(cite);
    copy.appendChild(kind);

    head.appendChild(key);
    head.appendChild(copy);
    return head;
  }

  async function fillCitations(note, scroll, token) {
    if (!note.citations || !note.citations.length) return;

    var box = document.createElement("div");
    box.className = "jb-cited";
    box.setAttribute("aria-live", "polite");
    box.innerHTML =
      '<p class="jb-cited__heading">Cited text <span>KJV</span></p>' +
      '<p class="jb-cited__loading">Loading cited text…</p>';
    scroll.appendChild(box);
    requestPosition();

    try {
      var books = Array.from(new Set(note.citations.map(function (c) { return c.book; })));
      var loaded = await Promise.all(
        books.map(function (code) {
          return loadBook(code).catch(function (err) {
            console.error(err);
            return null;
          });
        })
      );
      if (token !== renderToken) return;

      var byBook = new Map();
      books.forEach(function (code, index) {
        byBook.set(code, loaded[index]);
      });

      var loading = box.querySelector(".jb-cited__loading");
      if (loading) loading.remove();

      note.citations.forEach(function (citation) {
        var chapters = byBook.get(citation.book);
        var chapter = chapters && chapters[citation.chapter];
        var numbers = [];
        citation.verses.forEach(function (range) {
          for (var n = range[0]; n <= range[1]; n += 1) {
            if (chapter && chapter[n] != null) numbers.push(n);
          }
        });

        var item = document.createElement("div");
        item.className = "jb-cited__item";
        var ref = document.createElement("p");
        ref.className = "jb-cited__ref";
        ref.textContent = citation.label;
        var text = document.createElement("p");
        text.className = "jb-cited__text";

        if (!numbers.length) {
          text.className += " jb-cited__error";
          text.textContent = "Text not available.";
        } else {
          text.innerHTML = numbers
            .map(function (n) {
              return (
                '<span class="jb-cited__v">' +
                n +
                "</span>" +
                verseHTML(cleanUsfm(chapter[n]))
              );
            })
            .join(" ");
        }

        item.appendChild(ref);
        item.appendChild(text);
        box.appendChild(item);
      });

      requestPosition();
    } catch (err) {
      if (token !== renderToken) return;
      var loading = box.querySelector(".jb-cited__loading");
      if (loading) {
        loading.className = "jb-cited__error";
        loading.textContent = "The cited text could not be loaded.";
      }
      console.error(err);
    }
  }

  function position() {
    if (!active) return;
    var rect = active.getBoundingClientRect();
    if (!pinned && (rect.bottom < 0 || rect.top > window.innerHeight)) {
      close(true);
      return;
    }

    var width = pop.offsetWidth;
    var height = pop.offsetHeight;
    var edge = 10;
    var gap = 10;
    var placement = "bottom";
    var top = rect.bottom + gap;

    if (top + height > window.innerHeight - edge) {
      placement = "top";
      top = rect.top - height - gap;
    }
    if (top < edge) {
      top = Math.max(
        edge,
        Math.min(window.innerHeight - height - edge, rect.bottom + gap)
      );
    }

    var left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(edge, Math.min(left, window.innerWidth - width - edge));

    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
    pop.setAttribute("data-placement", placement);
  }

  function requestPosition() {
    if (raf) return;
    raf = window.requestAnimationFrame(function () {
      raf = 0;
      position();
    });
  }

  function open(btn, pin) {
    var note = notes[btn.getAttribute("data-note")];
    if (!note) return;
    clearHide();

    if (active && active !== btn) {
      active.setAttribute("aria-expanded", "false");
      active.removeAttribute("aria-describedby");
    }

    active = btn;
    pinned = !!pin;
    renderToken += 1;

    btn.setAttribute("aria-expanded", "true");
    btn.setAttribute("aria-describedby", "jb-pop");
    pop.innerHTML = "";
    pop.appendChild(makeHead(note, btn));

    var scroll = document.createElement("div");
    scroll.className = "jb-pop__scroll";
    var body = document.createElement("div");
    body.className = "jb-pop__body";
    body.innerHTML = note.html; // trusted editorial content
    scroll.appendChild(body);
    pop.appendChild(scroll);

    pop.classList.add("is-open");
    pop.setAttribute("aria-hidden", "false");
    pop.style.left = "-9999px";
    pop.style.top = "0px";
    position();

    fillCitations(note, scroll, renderToken);
    requestPosition();
  }

  function close(force) {
    if (!active) return;
    if (pinned && !force) return;
    active.setAttribute("aria-expanded", "false");
    active.removeAttribute("aria-describedby");
    active = null;
    pinned = false;
    renderToken += 1;
    clearHide();
    pop.classList.remove("is-open");
    pop.setAttribute("aria-hidden", "true");
  }

  function scheduleClose() {
    if (pinned) return;
    clearHide();
    hideTimer = window.setTimeout(function () {
      hideTimer = null;
      if (!pinned) close(true);
    }, 160);
  }

  markers.forEach(function (btn) {
    btn.addEventListener("pointerenter", function (event) {
      if (event.pointerType === "touch" || pinned) return;
      open(btn, false);
    });

    btn.addEventListener("pointerleave", function (event) {
      if (event.pointerType === "touch" || pinned) return;
      scheduleClose();
    });

    btn.addEventListener("focus", function () {
      if (pinned && active === btn) return;
      open(btn, false);
    });

    btn.addEventListener("blur", function () {
      if (!pinned) scheduleClose();
    });

    btn.addEventListener("click", function (event) {
      event.preventDefault();
      if (active === btn && pinned) {
        close(true);
      } else if (active === btn) {
        pinned = true;
      } else {
        open(btn, true);
      }
    });

    btn.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close(true);
    });
  });

  pop.addEventListener("pointerenter", function (event) {
    if (event.pointerType === "touch") return;
    clearHide();
  });

  pop.addEventListener("pointerleave", function (event) {
    if (event.pointerType === "touch") return;
    scheduleClose();
  });

  document.addEventListener("pointerdown", function (event) {
    if (!active) return;
    if (event.target.closest(".jb-note") || event.target.closest("#jb-pop")) return;
    if (pinned) close(true);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && active) {
      var last = active;
      close(true);
      last.focus({ preventScroll: true });
    }
  });

  var scroller = document.querySelector(".bible-view");
  if (scroller) scroller.addEventListener("scroll", requestPosition, { passive: true });
  window.addEventListener("scroll", requestPosition, { passive: true });
  window.addEventListener("resize", requestPosition);

  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      if (active) position();
    }).observe(pop);
  }

  var main = document.getElementById("bibleContent");
  var jbVersion = document.getElementById("jbVersion");
  var jbBook = document.getElementById("jbBook");
  var jbChapter = document.getElementById("jbChapter");
  var jbCommentary = document.getElementById("jbCommentary");
  var available = {};
  try {
    var availableEl = document.getElementById("jb-available");
    if (availableEl) available = JSON.parse(availableEl.textContent);
  } catch (err) {
    available = {};
  }

  function currentBookCode() {
    return main && main.dataset ? main.dataset.bookCode || "GEN" : "GEN";
  }

  function standardHref(bookCode, chapterNumber, versionValue, commentaryValue) {
    var params = new URLSearchParams();
    params.set("book", bookCode);
    params.set("chapter", String(chapterNumber));
    params.set("version", versionValue || "kjv");
    if (commentaryValue) params.set("commentary", commentaryValue);
    return "/bible/index.html?" + params.toString();
  }

  if (jbVersion) {
    jbVersion.addEventListener("change", function () {
      location.href = standardHref(
        currentBookCode(),
        main.dataset.chapter,
        this.value
      );
    });
  }

  if (jbBook) {
    jbBook.addEventListener("change", function () {
      location.href = standardHref(
        this.value,
        1,
        jbVersion ? jbVersion.value : "kjv"
      );
    });
  }

  if (jbChapter) {
    jbChapter.addEventListener("change", function () {
      var bookCode = currentBookCode();
      var number = parseInt(this.value, 10);
      var list = available[bookCode] || [];
      if (list.indexOf(number) >= 0) {
        location.href =
          "/bible/john-brown/" +
          (main.dataset.bookSlug || "genesis") +
          "/" +
          number +
          ".html";
      } else {
        location.href = standardHref(
          bookCode,
          number,
          jbVersion ? jbVersion.value : "kjv"
        );
      }
    });
  }

    // Added: offer Lange and Hutcheson where the commentary index lists them for this chapter.
    var extras = [
      { value: "lange", label: "John Peter Lange" },
      { value: "hutcheson", label: "George Hutcheson" }
    ];
    var johnbrownOpt = jbCommentary.querySelector('option[value="johnbrown"]');
    extras.forEach(function (item) {
      if (jbCommentary.querySelector('option[value="' + item.value + '"]')) return;
      var opt = document.createElement("option");
      opt.value = item.value;
      opt.textContent = item.label;
      if (johnbrownOpt) jbCommentary.insertBefore(opt, johnbrownOpt);
      else jbCommentary.appendChild(opt);
    });
    fetch("/bible/commentary/availability.json")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (index) {
        if (!index) return;
        var book = String(currentBookCode() || "").toUpperCase();
        var chapter = parseInt(main && main.dataset ? main.dataset.chapter : "", 10);
        extras.forEach(function (item) {
          var opt = jbCommentary.querySelector('option[value="' + item.value + '"]');
          var books = index[item.value];
          var list = books && (books[book] || books[book.toLowerCase()]);
          if (opt && (!list || list.indexOf(chapter) < 0)) opt.remove();
        });
      })
      .catch(function () { /* keep the options if the index cannot be loaded */ });
  if (jbCommentary) {
    jbCommentary.addEventListener("change", function () {
      if (this.value === "johnbrown") return;
      location.href = standardHref(
        currentBookCode(),
        main.dataset.chapter,
        jbVersion ? jbVersion.value : "kjv",
        this.value
      );
    });
  }

  // Deep link for testing and teaching: ?note=gn39-279-7
  var wanted = new URLSearchParams(window.location.search).get("note");
  if (wanted) {
    var target = markers.filter(function (marker) {
      return marker.getAttribute("data-note") === wanted;
    })[0];
    if (target) {
      window.setTimeout(function () {
        target.scrollIntoView({ block: "center", behavior: "auto" });
        open(target, true);
      }, 180);
    }
  }
})();
