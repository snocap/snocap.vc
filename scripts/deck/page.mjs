// The deck page shell. Content arrives only through the bundle and the title.
const STUB =
  '  !(function (t, e) {\n    var o, n, p, r;\n    e.__SV ||\n      ((window.posthog = e),\n      (e._i = []),\n      (e.init = function (i, s, a) {\n        function g(t, e) {\n          var o = e.split(".");\n          2 == o.length && ((t = t[o[0]]), (e = o[1])),\n            (t[e] = function () {\n              t.push([e].concat(Array.prototype.slice.call(arguments, 0)));\n            });\n        }\n        ((p = t.createElement("script")).type = "text/javascript"),\n          (p.crossOrigin = "anonymous"),\n          (p.async = !0),\n          (p.src = s.api_host + "/static/array.js"),\n          (r = t.getElementsByTagName("script")[0]).parentNode.insertBefore(\n            p,\n            r,\n          );\n        var u = e;\n        for (\n          void 0 !== a ? (u = e[a] = []) : (a = "posthog"),\n            u.people = u.people || [],\n            u.toString = function (t) {\n              var e = "posthog";\n              return (\n                "posthog" !== a && (e += "." + a), t || (e += " (stub)"), e\n              );\n            },\n            u.people.toString = function () {\n              return u.toString(1) + ".people (stub)";\n            },\n            o =\n              "init capture register register_once unregister opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing startSessionRecording identify alias setPersonProperties group resetGroups getGroups getDistinctId getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep".split(\n                " ",\n              ),\n            n = 0;\n          n < o.length;\n          n++\n        )\n          g(u, o[n]);\n        e._i.push([i, s, a]);\n      }),\n      (e.__SV = 1));\n  })(document, window.posthog || []);';

const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

/** Renders index.html. The tracker loads after the stage element and before the bundle, so it sees the first slide. */
export function renderPage({
  title,
  locale,
  pdf,
  deckId,
  posthogKey,
  scripts,
}) {
  return `<!doctype html>
<html lang="${escapeHtml(locale)}" data-pdf="${escapeHtml(pdf)}" data-deck-id="${escapeHtml(deckId)}">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="robots" content="noindex" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Fira+Mono:wght@400;500;700&display=swap" rel="stylesheet" />
    <link rel="stylesheet" href="deck.css" />
    <style>html,body{margin:0;padding:0;background:#0a0a0a}*{box-sizing:border-box}body{font-family:"Inter",system-ui,sans-serif}</style>
${scripts.map((s) => `    <script src="${s}"></script>`).join("\n")}
    <script>${STUB}</script>
    <script>window.__POSTHOG_KEY = ${JSON.stringify(String(posthogKey)).replace(/</g, "\\u003c")};</script>
  </head>
  <body>
    <deck-stage id="deck" width="1920" height="1080"></deck-stage>
    <script src="deck-tracker.js"></script>
    <script src="deck.js"></script>
  </body>
</html>
`;
}
