(() => {
  "use strict";

  const ENDPOINT_PATH_RE =
    /\/ajax\/\d+\/Grade\/DefaultController\/examStatistic\?gradeId=(\d+)/i;
  const ENDPOINT_ANY_RE = /examStatistic\?gradeId=(\d+)/i;
  const STATISTIC_SELECTOR = [
    'a[href*="examStatistic" i]',
    '[data-url*="examStatistic" i]',
    '[data-href*="examStatistic" i]',
    '[data-remote*="examStatistic" i]',
    '[onclick*="examStatistic" i]',
  ].join(", ");
  const DEFAULT_SETTINGS = {
    highlightOwnGrade: true,
    showStatistics: true,
  };
  const extensionApi = globalThis.browser ?? globalThis.chrome;

  const statisticRequests = new Map();
  let settings = { ...DEFAULT_SETTINGS };

  function decodeHtmlEntities(value) {
    const textarea = document.createElement("textarea");
    textarea.innerHTML = value;
    return textarea.value;
  }

  function normalizeCandidate(value) {
    if (!value || typeof value !== "string") return null;

    const decoded = decodeHtmlEntities(value).replace(/\\\//g, "/");
    const pathMatch = decoded.match(ENDPOINT_PATH_RE);
    if (pathMatch) {
      try {
        return new URL(pathMatch[0], location.origin).href;
      } catch (_) {
        return null;
      }
    }

    const anyMatch = decoded.match(ENDPOINT_ANY_RE);
    if (anyMatch) {
      return `${location.origin}/ajax/19/Grade/DefaultController/examStatistic?gradeId=${encodeURIComponent(anyMatch[1])}`;
    }

    return null;
  }

  function findStatisticTarget(event) {
    const path =
      typeof event.composedPath === "function" ? event.composedPath() : [];

    for (const node of path) {
      if (!(node instanceof Element)) continue;
      const url = getStatisticUrl(node);
      if (url && hasVisibleAverage(node)) return { element: node, url };
    }

    return null;
  }

  function hasVisibleAverage(element) {
    return /^\d+(?:[,.]\d+)?$/.test(element.textContent?.trim() || "");
  }

  // Rounds a grade average to its nearest grade class, e.g. "1,7" -> 2.
  function parseGradeCategory(text) {
    const match = text?.trim().match(/^([1-5](?:[,.]\d+)?)$/);
    if (!match) return null;
    return Math.round(Number(match[1].replace(",", ".")));
  }

  function findOwnGradeCategory(element) {
    const row = element.closest("tr");
    const statisticCell = element.closest("td, th");
    if (!row || !statisticCell) return null;

    for (const cell of row.cells) {
      if (cell === statisticCell) break;

      const grade = parseGradeCategory(cell.textContent);
      if (grade !== null) return grade;
    }

    return null;
  }

  function getStatisticUrl(element) {
    if (element instanceof HTMLAnchorElement && element.href) {
      const fromHref = normalizeCandidate(element.href);
      if (fromHref) return fromHref;
    }

    for (const attribute of element.attributes) {
      const candidate = normalizeCandidate(attribute.value);
      if (candidate) return candidate;
    }

    return null;
  }

  function parseQuotedArray(source) {
    const values = [];
    const tokenRe = /'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g;
    let match;

    while ((match = tokenRe.exec(source)) !== null) {
      const raw = match[1] !== undefined ? match[1] : match[2];
      values.push(
        raw
          .replace(/\\'/g, "'")
          .replace(/\\"/g, '"')
          .replace(/\\n/g, "\n")
          .replace(/\\r/g, "\r")
          .replace(/\\t/g, "\t")
          .replace(/\\\\/g, "\\"),
      );
    }

    return values;
  }

  function parseStatisticResponse(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const title =
      doc.querySelector(".modal-title")?.textContent?.trim() ||
      "Prüfungsstatistik";
    const scriptText = Array.from(doc.scripts)
      .map((script) => script.textContent || "")
      .find((text) => /labels\s*:/.test(text) && /data\s*:/.test(text));

    if (!scriptText) {
      const loginForm = doc.querySelector(
        'input[type="password"], form[action*="login" i]',
      );
      if (loginForm) {
        throw new Error(
          "Deine FHDW-Sitzung scheint abgelaufen zu sein. Bitte melde dich neu an und versuche es erneut.",
        );
      }
      throw new Error(
        "Im Server-Response wurden keine Statistikdaten gefunden.",
      );
    }

    const labelsMatch = scriptText.match(/labels\s*:\s*\[([\s\S]*?)\]\s*,/);
    const dataMatch = scriptText.match(/\bdata\s*:\s*\[([\s\S]*?)\]/);
    const datasetLabelMatch = scriptText.match(
      /\blabel\s*:\s*(['"])(.*?)\1\s*,/,
    );

    if (!labelsMatch || !dataMatch) {
      throw new Error(
        "Die Statistikdaten konnten nicht aus dem FHDW-Response gelesen werden.",
      );
    }

    const labels = parseQuotedArray(labelsMatch[1]);
    const values = dataMatch[1]
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((value) => Number.isFinite(value));

    if (!labels.length || labels.length !== values.length) {
      throw new Error(
        "Die Anzahl der Notenklassen passt nicht zu den gelieferten Werten.",
      );
    }

    return {
      title,
      datasetLabel: datasetLabelMatch?.[2] || "Notenanzahl",
      labels,
      values,
    };
  }

  function renderInlineStatistic(container, statistic, ownGradeCategory) {
    const total = statistic.values.reduce((sum, value) => sum + value, 0);
    if (total <= 0) {
      container.remove();
      return;
    }

    const maxValue = Math.max(1, ...statistic.values);
    const chart = document.createElement("div");
    chart.className = "fhdw-statfix-inline-chart";
    chart.setAttribute("role", "img");
    chart.setAttribute(
      "aria-label",
      `${statistic.title}: ${total} ${total === 1 ? "Eintrag" : "Einträge"}`,
    );

    statistic.labels.forEach((label, index) => {
      const value = statistic.values[index];
      const percentOfTotal = total > 0 ? (value / total) * 100 : 0;

      const column = document.createElement("div");
      column.className = "fhdw-statfix-inline-column";
      if (Number.parseInt(label, 10) === ownGradeCategory) {
        column.classList.add("fhdw-statfix-own-grade");
      }

      const count = document.createElement("span");
      count.className = "fhdw-statfix-inline-count";
      count.textContent = value.toLocaleString("de-DE");

      const bar = document.createElement("div");
      bar.className = "fhdw-statfix-inline-bar";
      bar.style.height = `${(value / maxValue) * 100}%`;
      bar.title = `${label}: ${value} (${percentOfTotal.toLocaleString("de-DE", { maximumFractionDigits: 1 })} %)`;

      const grade = document.createElement("span");
      grade.className = "fhdw-statfix-inline-grade";
      grade.textContent = label;

      column.append(count, bar, grade);
      chart.appendChild(column);
    });

    container.classList.remove(
      "fhdw-statfix-inline-loading",
      "fhdw-statfix-inline-error",
    );
    container.textContent = "";
    container.title = `${statistic.title} · ${statistic.datasetLabel} · ${total} ${total === 1 ? "Eintrag" : "Einträge"}`;
    container.appendChild(chart);
  }

  function loadStatistic(url) {
    if (!statisticRequests.has(url)) {
      const request = fetch(url, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          "X-Requested-With": "XMLHttpRequest",
        },
      })
        .then((response) => {
          if (!response.ok)
            throw new Error(`FHDW antwortet mit HTTP ${response.status}.`);
          return response.text();
        })
        .then(parseStatisticResponse)
        .catch((error) => {
          statisticRequests.delete(url);
          throw error;
        });

      statisticRequests.set(url, request);
    }

    return statisticRequests.get(url);
  }

  function enhanceStatisticElement(element, url = getStatisticUrl(element)) {
    if (
      !settings.showStatistics ||
      !url ||
      !hasVisibleAverage(element) ||
      element.dataset.fhdwStatfixInline === "true"
    )
      return;
    element.dataset.fhdwStatfixInline = "true";

    const container = document.createElement("span");
    container.className = "fhdw-statfix-inline fhdw-statfix-inline-loading";
    container.setAttribute("aria-label", "Prüfungsstatistik wird geladen");
    element.insertAdjacentElement("afterend", container);

    const ownGradeCategory = findOwnGradeCategory(element);
    loadStatistic(url)
      .then((statistic) =>
        renderInlineStatistic(container, statistic, ownGradeCategory),
      )
      .catch((error) => {
        container.classList.remove("fhdw-statfix-inline-loading");
        container.classList.add("fhdw-statfix-inline-error");
        container.textContent = "!";
        container.title =
          error instanceof Error ? error.message : String(error);
        console.error("[FHDW Statistik Fix]", error);
      });
  }

  function scanStatisticElements(root) {
    const candidates = [];
    if (root instanceof Element && root.matches(STATISTIC_SELECTOR))
      candidates.push(root);
    if (root instanceof Document || root instanceof Element) {
      candidates.push(...root.querySelectorAll(STATISTIC_SELECTOR));
    }

    candidates.forEach((element) => enhanceStatisticElement(element));
  }

  function initializeInlineStatistics() {
    applySettings();
    scanStatisticElements(document);

    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        scanStatisticElements(mutation.target);
        mutation.addedNodes.forEach((node) => scanStatisticElements(node));
      });
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  function applySettings() {
    document.documentElement.classList.toggle(
      "fhdw-statfix-highlight-own-grade",
      settings.highlightOwnGrade,
    );
    document.documentElement.classList.toggle(
      "fhdw-statfix-hide-statistics",
      !settings.showStatistics,
    );

    if (settings.showStatistics) scanStatisticElements(document);
  }

  async function loadSettings() {
    const storedSettings =
      await extensionApi.storage.local.get(DEFAULT_SETTINGS);
    settings = { ...DEFAULT_SETTINGS, ...storedSettings };
  }

  function onClick(event) {
    if (!(event.target instanceof Element)) return;

    const target = findStatisticTarget(event);
    if (!target) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    enhanceStatisticElement(target.element, target.url);
  }

  window.addEventListener("click", onClick, true);

  extensionApi.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;

    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (changes[key]) settings[key] = changes[key].newValue;
    }
    applySettings();
  });

  loadSettings().then(() => {
    if (document.readyState === "loading") {
      document.addEventListener(
        "DOMContentLoaded",
        initializeInlineStatistics,
        { once: true },
      );
    } else {
      initializeInlineStatistics();
    }
  });
})();
