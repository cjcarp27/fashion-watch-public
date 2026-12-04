#!/usr/bin/env python3
"""Build web/metrics.html (the Metrics page): summary statistics of the data we hold, as one self-contained page.

    .venv/bin/python web/tools/make_metrics.py        # needs BigQuery read access; about 1 MB scanned

Reads the website tables in BigQuery (incidents and their labels), the FMDB agency and roster tables,
the DOJ-file screening tables for agencies, and the self-collected CSV, then writes the numbers into the page as a snapshot. Rerun to refresh.
"""
import csv, json, re, sys, collections, datetime
from pathlib import Path
from google.cloud import bigquery

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
bq = bigquery.Client(project="fashion-watch")


def q(sql):
    return [dict(r) for r in bq.query(sql).result()]


def rows(sql, *cols):
    return [[r[c] for c in cols] if len(cols) > 1 else r[cols[0]] for r in q(sql)]


V = "`fashion-watch.web.v_incidents`"
data = {"built": datetime.date.today().isoformat()}

# ---- news incidents
d = q(f"SELECT COUNT(*) n, SUM(n_articles) articles, MIN(first_published) first, MAX(first_published) last, COUNTIF(country IS NULL) no_country FROM {V}")[0]
data["incidents"] = {k: str(v) for k, v in d.items()}
data["by_year"] = q("SELECT year, SUM(n) n FROM `fashion-watch.web.v_incidents_by_month` GROUP BY year ORDER BY year")
data["by_category"] = q("SELECT category, SUM(n) n FROM `fashion-watch.web.v_incidents_by_category` GROUP BY 1 ORDER BY 2 DESC")
data["by_country"] = q("SELECT country, SUM(n) n FROM `fashion-watch.web.v_incidents_by_country` GROUP BY 1 ORDER BY 2 DESC")
data["by_reach"] = q(f"SELECT lead_reach, COUNT(*) n FROM {V} GROUP BY 1 ORDER BY 2 DESC")
T = "'industry_tied' IN UNNEST(categories)"
data["tied"] = q(f"SELECT COUNT(*) n FROM {V} WHERE {T}")[0]["n"]
data["by_year_tied"] = q(f"SELECT EXTRACT(YEAR FROM first_published) year, COUNT(*) n FROM {V} WHERE {T} GROUP BY 1 ORDER BY 1")
data["tied_category"] = q(f"SELECT category, COUNT(*) n FROM {V}, UNNEST(categories) category WHERE {T} AND category != 'industry_tied' GROUP BY 1 ORDER BY 2 DESC")
# how the pipeline narrows the news down
data["funnel"] = {
    "candidates": q("SELECT COUNT(*) n FROM `fashion-watch.web.candidate_articles`")[0]["n"],
    "kept": q("SELECT COUNT(*) n FROM `fashion-watch.web.incident_articles`")[0]["n"],
}
# the hand-written headline labels (data/incidents/labels): one label per story, counted per story
A = "`fashion-watch.web.incident_articles`"
data["by_link"] = q(f"SELECT link, COUNT(DISTINCT story_key) n FROM {A} GROUP BY 1 ORDER BY 2 DESC")
data["by_topic"] = q(f"SELECT topic, COUNT(DISTINCT story_key) n FROM {A} GROUP BY 1 ORDER BY 2 DESC")
data["stories"] = q(f"SELECT COUNT(DISTINCT story_key) n FROM {A}")[0]["n"]
data["by_outlets"] = q(f"""SELECT CASE WHEN n_outlets = 1 THEN '1 outlet' WHEN n_outlets <= 4 THEN '2 to 4 outlets'
    WHEN n_outlets <= 9 THEN '5 to 9 outlets' ELSE '10 or more outlets' END bucket, MIN(n_outlets) o, COUNT(*) n FROM {V} GROUP BY 1 ORDER BY 2""")
data["top_outlets"] = q(f"SELECT domain, COUNT(DISTINCT story_key) n FROM {A} GROUP BY 1 ORDER BY 2 DESC LIMIT 10")
data["outlets"] = q(f"SELECT COUNT(DISTINCT domain) n FROM {A}")[0]["n"]

# ---- the industry: FMDB agencies and their rosters (counts only; models are pseudonymous keys)
M = "`fashion-watch.stg.fmdb_agency_models`"
data["agency_country"] = q("SELECT country, COUNT(*) n FROM `fashion-watch.stg.fmdb_agencies` WHERE country IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10")
data["agency_countries"] = q("SELECT COUNT(DISTINCT country) n FROM `fashion-watch.stg.fmdb_agencies`")[0]["n"]
data["models"] = q(f"""SELECT COUNT(DISTINCT model_key) n, COUNT(DISTINCT IF(roster = 'current', model_key, NULL)) current_n,
    COUNT(DISTINCT IF(gender = 'f', model_key, NULL)) women, COUNT(DISTINCT IF(gender = 'm', model_key, NULL)) men,
    COUNT(DISTINCT IF(nationality IS NULL, model_key, NULL)) no_nationality FROM {M}""")[0]
data["model_nationality"] = q(f"SELECT nationality, COUNT(DISTINCT model_key) n FROM {M} WHERE nationality IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10")
data["model_agencies"] = q(f"""SELECT CASE WHEN k = 1 THEN '1 agency' WHEN k <= 3 THEN '2 to 3 agencies' WHEN k <= 5 THEN '4 to 5 agencies' ELSE '6 or more agencies' END bucket,
    MIN(k) o, COUNT(*) n FROM (SELECT model_key, COUNT(DISTINCT agency_id) k FROM {M} WHERE roster = 'current' GROUP BY 1) GROUP BY 1 ORDER BY 2""")

# ---- agencies and the DOJ files
data["fmdb_agencies"] = q("SELECT COUNT(*) n FROM `fashion-watch.stg.fmdb_agencies`")[0]["n"]
data["doj_signal"] = q("SELECT best_signal, COUNT(*) n FROM `fashion-watch.matching.agency_doj_summary` GROUP BY 1 ORDER BY 2 DESC")
prof = q("""SELECT agency_name, documents_naming, named_legal, named_financial, named_email, named_record, named_news, named_other,
            emails_with_epstein_address, roster_models FROM `fashion-watch.core.agency_profiles` ORDER BY documents_naming DESC""")
data["profiles"] = {"n": len(prof), "top": prof[:12],
                    "by_type": {k: sum(p[k] or 0 for p in prof) for k in ("named_legal", "named_financial", "named_email", "named_record", "named_news", "named_other")},
                    "with_epstein_email": sum(1 for p in prof if (p["emails_with_epstein_address"] or 0) > 0)}

# ---- self-collected cases
# The charts count the published cases only, by the same rule as the website (data/self-collected/publication.py).
sys.path.insert(0, str(ROOT / "data/self-collected"))
from publication import CSV, held_reason  # noqa: E402  (the private research sheet and the rule for what is published)
collected = [c for c in csv.DictReader(open(CSV, encoding="utf-8-sig")) if any(c.values())]
held = collections.Counter(held_reason(c) for c in collected if held_reason(c))
cases = [c for c in collected if held_reason(c) is None]
count = lambda key: collections.Counter(c[key] for c in cases if c[key]).most_common()
generic = re.compile(r"^(Independent|Non-branded|Unnamed|Fake)")
jur = collections.Counter()
for c in cases:
    j = c["Target jurisdiction"]
    jur["Unknown" if j == "Unknown" else "Outside New York, Los Angeles, Miami" if j.startswith("Outside") else
        next((k for k in ("New York", "Los Angeles", "Miami") if k in j), "Other")] += 1
decades = collections.Counter()
for c in cases:
    m = re.search(r"\b((?:19|20)\d)\d\b", c["Alleged Period"])
    if m:
        decades[m.group(1) + "0s"] += 1
# Exact counts only. (Charts that guessed the abuser's role, minors and fake agencies from keywords were removed
# 2026-12-04: a hand check found about 1 case in 12 in the wrong group.)
patterns = [["The accuser is named publicly", sum(c["Accuser Identity"] == "Named" for c in cases)],
            ["A court case is linked", sum(bool(c["Court case(s): full title, linked"]) for c in cases)],
            ["Ended in a conviction", sum(c["Status"] == "Convicted" for c in cases)]]
data["cases"] = {
    "patterns": sorted(patterns, key=lambda p: -p[1]),
    "collected": len(collected),
    "held_unverified": held["not verified"] + held["anonymous social media source"],
    "held_unlinked": sum(held.values()) - held["not verified"] - held["anonymous social media source"],
    "n": len(cases), "companies": len({c["Company"] for c in cases}),
    "status": count("Status"), "verification": count("Verification"),
    "top_companies": [x for x in count("Company") if not generic.match(x[0])][:10],
    "jurisdiction": jur.most_common(), "decades": sorted(decades.items()),
    "with_court_case": sum(1 for c in cases if c["Court case(s): full title, linked"]),
}

# ---- the sources behind the page, from the provenance table
data["sources"] = q("""SELECT system, ANY_VALUE(publisher) publisher, ANY_VALUE(licence) licence, CAST(MAX(DATE(retrieved_at)) AS STRING) retrieved
    FROM `fashion-watch.core.sources` WHERE system IN ('gdelt', 'fmdb', 'doj') GROUP BY 1""")

# ---- agencies named in the Epstein files: distinct agencies (an agency's offices share one `base` name) matched
# on their full name or email domain. Matches on a common word or brand name are left out, and so are these
# full-name matches that a hand check (2026-12-04) found to be other text ("Little Saint James management",
# "Compare Mac Models, Apple.com", Spanish "la agencia", an OCR misreading of MC2, ...).
FALSE_MATCHES = {"100% Management", "Mac Models", "The Four Models", "La Agencia", "James Management", "ING Models",
                 "The Youngbloods", "Independent Model Management", "MO Model Management"}
named = [b for b in rows("""SELECT DISTINCT base FROM `fashion-watch.matching.agency_doj_summary`
    WHERE best_signal IN ('name_full', 'email_domain')""", "base") if b not in FALSE_MATCHES]
data["agencies_distinct"] = q("SELECT COUNT(DISTINCT base_name_norm) n FROM `fashion-watch.stg.fmdb_agencies`")[0]["n"]

# ---- the headline numbers, shown on the Metrics page and under the homepage title
n = lambda v: f"{int(v):,}"
inc, sig = data["incidents"], {s["best_signal"]: s["n"] for s in data["doj_signal"]}
data["tiles"] = [
    [n(inc["n"]), "incidents reported in the news",
     f"{n(inc['articles'])} articles, {inc['first'][:4]} to {inc['last'][:7]}."],
    [n(data["tied"]), "of them tied to the industry",
     "The harm came through fashion work: on the job, by someone in an industry role, or through a modelling offer."],
    [n(data["cases"]["n"]), "research cases published",
     f"Across {n(data['cases']['companies'])} companies. {n(data['cases']['with_court_case'])} have a court case linked."],
    [n(len(named)), "modeling agencies are named in the Epstein files",
     f"Distinct agencies whose full name or email domain appears in a document, out of {n(data['agencies_distinct'])} "
     f"in the directory. An agency's offices are counted once. A name appearing is a mention, not a finding."],
]
# The homepage shows its tiles from this file, so it always agrees with the Metrics page. The homepage swaps
# the Epstein-files tile (which needs the explanation on the Metrics page) for the convictions among our cases.
convicted = sum(c["Status"] == "Convicted" for c in cases)
home = data["tiles"][:3] + [[n(convicted), "research cases ended in a conviction",
                             f"Of the {n(len(cases))} published cases. Each links to the court record or coverage."]]
(WEB / "static/headline-numbers.json").write_text(json.dumps({"tiles": home}))

html = (WEB / "metrics.template.html").read_text()
html = html.replace("/*DATA*/null", json.dumps(data, default=str).replace("</", "<\\/"))  # "</script>" in the data must not end the script
html = html.replace("/*WORLD*/null", (WEB / "static/world.json").read_text())
(WEB / "metrics.html").write_text(html)
print("wrote web/metrics.html")
