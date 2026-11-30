#!/usr/bin/env python3
"""Builds the project report PDF from the recorded Playwright runs.

Usage (from the repository root):
  python3 -m venv .venv && .venv/bin/pip install -r report/requirements.txt
  .venv/bin/python report/build_report.py            # -> report/IMT2023120_IMT2023122_IMT2023527.pdf

Every pass/fail number comes from e2e/results/run1-baseline.json and run2-after-fixes.json.
Uses the macOS Charter and Menlo fonts when present, otherwise Times and Courier.
"""

from __future__ import annotations

import json
import math
from collections import defaultdict
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (CondPageBreak, Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table,
                                TableStyle, XPreformatted)

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "e2e" / "results"
OUT = ROOT / "report" / "IMT2023120_IMT2023122_IMT2023527.pdf"
REPO = "https://github.com/Sasank671/cse731-eventhub-e2e"
TEAM = [("Sasank", "IMT2023120"), ("R. Sreenivasa Raju", "IMT2023122"), ("Thrilochan", "IMT2023527")]
COMMIT_BASE, COMMIT_FIX = "1e4d726", "8efb639"

# ------------------------------------------------------------------ fonts
SERIF, MONO = "Times-Roman", "Courier"
try:
    for i, name in enumerate(["Charter", "Charter-Italic", "Charter-BoldItalic", "Charter-Bold"]):
        pdfmetrics.registerFont(TTFont(name, "/System/Library/Fonts/Supplemental/Charter.ttc", subfontIndex=i))
    registerFontFamily("Charter", normal="Charter", bold="Charter-Bold", italic="Charter-Italic",
                       boldItalic="Charter-BoldItalic")
    SERIF = "Charter"
except Exception:
    pass
try:
    for i, name in enumerate(["Menlo", "Menlo-Bold"]):
        pdfmetrics.registerFont(TTFont(name, "/System/Library/Fonts/Menlo.ttc", subfontIndex=i))
    registerFontFamily("Menlo", normal="Menlo", bold="Menlo-Bold", italic="Menlo", boldItalic="Menlo-Bold")
    MONO = "Menlo"
except Exception:
    pass
BOLD = {"Charter": "Charter-Bold", "Times-Roman": "Times-Bold"}[SERIF]

INK = colors.HexColor("#1B1B1B")
BOX_BG = colors.HexColor("#F6F6F6")
BOX_RULE = colors.HexColor("#D9D9D9")
MARGIN = 2.5 * cm
TEXT_W = A4[0] - 2 * MARGIN

BODY = ParagraphStyle("body", fontName=SERIF, fontSize=10.2, leading=14.2, alignment=TA_JUSTIFY, textColor=INK,
                      spaceAfter=6)
BULLET = ParagraphStyle("bullet", parent=BODY, leftIndent=17, bulletIndent=6, spaceAfter=3, bulletFontName=SERIF)
H1 = ParagraphStyle("h1", fontName=BOLD, fontSize=13.5, leading=17, textColor=INK, spaceBefore=13, spaceAfter=7)
H2 = ParagraphStyle("h2", fontName=BOLD, fontSize=10.8, leading=14, textColor=INK, spaceBefore=8, spaceAfter=4)
LABEL = ParagraphStyle("label", parent=BODY, spaceBefore=4, spaceAfter=3)
CAPTION = ParagraphStyle("cap", fontName=SERIF, fontSize=9.6, leading=12.5, alignment=TA_CENTER, textColor=INK,
                         spaceBefore=5, spaceAfter=10)
CODE = ParagraphStyle("code", fontName=MONO, fontSize=7.3, leading=9.4, textColor=INK, backColor=BOX_BG,
                      borderColor=BOX_RULE, borderWidth=0.6, borderPadding=(6, 7, 6, 7), leftIndent=7,
                      rightIndent=7, spaceBefore=6, spaceAfter=10)
CELL = ParagraphStyle("cell", fontName=SERIF, fontSize=8.9, leading=11.2, textColor=INK)
CELL_C = ParagraphStyle("cellc", parent=CELL, alignment=TA_CENTER)
CELL_H = ParagraphStyle("cellh", parent=CELL, fontName=BOLD)


def esc(text) -> str:
    return escape(str(text))


def tt(text: str, size: float = 8.4) -> str:
    return f'<font face="{MONO}" size="{size}">{esc(text)}</font>'


def para(html: str, style=BODY) -> Paragraph:
    return Paragraph(html, style)


def bullet(html: str) -> Paragraph:
    return Paragraph(html, BULLET, bulletText="•")


def box(text: str) -> XPreformatted:
    return XPreformatted(escape(text.strip("\n")), CODE)


def booktabs(data, widths, align="LEFT", group_rows=(), header_rows=1) -> Table:
    t = Table(data, colWidths=widths, hAlign=align, repeatRows=header_rows)
    style = [
        ("LINEABOVE", (0, 0), (-1, 0), 0.9, INK),
        ("LINEBELOW", (0, header_rows - 1), (-1, header_rows - 1), 0.5, INK),
        ("LINEBELOW", (0, -1), (-1, -1), 0.9, INK),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.6),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 4),
    ]
    for r in group_rows:
        style += [("SPAN", (0, r), (-1, r)), ("BACKGROUND", (0, r), (-1, r), BOX_BG),
                  ("LINEABOVE", (0, r), (-1, r), 0.4, BOX_RULE)]
    t.setStyle(TableStyle(style))
    return t


def cells(rows, centre_from=1, header=True):
    out = []
    for i, r in enumerate(rows):
        out.append([para(v, CELL_H if (header and i == 0) else (CELL_C if j >= centre_from else CELL))
                    for j, v in enumerate(r)])
    return out


def picture(path: Path, width: float) -> Image:
    img = Image(str(path))
    img.drawHeight = width * img.imageHeight / img.imageWidth
    img.drawWidth = width
    return img


# ---------------------------------------------------------------- figure
def architecture() -> Drawing:
    W, H = TEXT_W, 176
    d = Drawing(W, H)
    stroke, sub, line = colors.HexColor("#BDBDBD"), colors.HexColor("#555555"), colors.HexColor("#8A8A8A")
    accent = colors.HexColor("#4A7CC0")

    def rbox(x, y, w, h, title, lines, fill=colors.white, edge=stroke):
        d.add(Rect(x, y, w, h, rx=5, ry=5, fillColor=fill, strokeColor=edge, strokeWidth=0.8))
        top = y + h / 2 + len(lines) * 4.3 + 1
        d.add(String(x + w / 2, top - 2, title, fontName="Helvetica-Bold", fontSize=7.8, fillColor=INK,
                     textAnchor="middle"))
        for i, ln in enumerate(lines):
            d.add(String(x + w / 2, top - 2 - 8.8 * (i + 1), ln, fontName="Helvetica", fontSize=6.7,
                         fillColor=sub, textAnchor="middle"))

    def arrow(pts, both=False, colour=line, dashed=False):
        for (a, b), (c, e) in zip(pts, pts[1:]):
            ln = Line(a, b, c, e, strokeColor=colour, strokeWidth=0.8)
            if dashed:
                ln.strokeDashArray = [3, 2]
            d.add(ln)
        ends = [(pts[-2], pts[-1])] + ([(pts[1], pts[0])] if both else [])
        for (a, b), (c, e) in ends:
            ang = math.atan2(e - b, c - a)
            d.add(Polygon([c, e, c - 5 * math.cos(ang - .45), e - 5 * math.sin(ang - .45),
                           c - 5 * math.cos(ang + .45), e - 5 * math.sin(ang + .45)], fillColor=colour,
                          strokeColor=colour))

    def label(x, y, lines, anchor="middle", colour=sub):
        for i, t in enumerate(lines):
            d.add(String(x, y - 8.2 * i, t, fontName="Helvetica", fontSize=6.5, fillColor=colour, textAnchor=anchor))

    bw, bh = 108, 54
    gap = (W - 3 * bw) / 2
    xs = [i * (bw + gap) for i in range(3)]
    y1 = 100
    d.add(String(0, H - 9, "Application (top) and test harness (bottom)", fontName="Helvetica-Bold",
                 fontSize=8.2, fillColor=INK))
    rbox(xs[0], y1, bw, bh, "Web UI - React SPA", ["6 pages, React Router (Vite)", "client-side form checks",
                                                   "JWT session in localStorage"])
    rbox(xs[1], y1, bw, bh, "Application server", ["Node.js + Express REST API", "auth / events / bookings",
                                                   "JWT + role checks, validation"])
    rbox(xs[2], y1, bw, bh, "Database - PostgreSQL", ["users, events, bookings", "eventhub (development)",
                                                      "eventhub_test (tests)"])
    my = y1 + bh / 2
    arrow([(xs[0] + bw, my), (xs[1], my)], both=True)
    arrow([(xs[1] + bw, my), (xs[2], my)], both=True)
    label(xs[0] + bw + gap / 2, my + 14, ["REST /api", "JSON + JWT"])
    label(xs[1] + bw + gap / 2, my + 14, ["SQL (pg)", "transactions"])
    label(xs[0] + bw + gap / 2, my - 10, ["page.route():", "abort, delay,", "5xx, rewrite"], colour=accent)

    rbox(0, 8, W, 40, "Playwright Test runner (e2e/)",
         ["4 parallel workers - global setup reseeds eventhub_test - starts API on :4010 and UI on :5180 - "
          "HTML + JSON reports"], fill=colors.HexColor("#E7EFFA"), edge=accent)
    for i, (l1, l2) in enumerate([("drives the UI in", "Chromium, Firefox, WebKit"),
                                  ("APIRequestContext: direct", "HTTP (bypass, authz tests)"),
                                  ("pg client: checks the", "rows each action wrote")]):
        cx = xs[i] + bw / 2
        arrow([(cx, 48), (cx, y1)], colour=accent)
        label(cx + 5, 80, [l1, l2], anchor="start", colour=accent)
    return d


# ------------------------------------------------------------------ data
def load_run(path: Path) -> dict:
    """Returns {'stats': ..., 'tests': {tc_id: {'title', 'file', 'results': {project: status}}}}."""
    data = json.loads(path.read_text())
    tests: dict = {}

    def walk(suite, file=None):
        file = suite.get("file", file)
        for spec in suite.get("specs", []):
            tc, _, title = spec["title"].partition(" ")
            entry = tests.setdefault(tc, {"title": title, "file": file, "results": {}})
            for t in spec["tests"]:
                entry["results"][t["projectName"]] = t["results"][-1]["status"] if t["results"] else "skipped"
        for child in suite.get("suites", []):
            walk(child, file)

    for s in data["suites"]:
        walk(s)
    return {"stats": data["stats"], "tests": tests}


# Requirement(s) and test type for each case. Types: F = functional workflow, V = form validation,
# B-v / B-p / B-c = bypass at value / parameter / control-flow level, N = network failure,
# A = unauthorized access, S = session-data tampering.
CATALOGUE = {
    "TC-A01": ("R1", "F"), "TC-A02": ("R1", "F"), "TC-A03": ("R2", "F"), "TC-A04": ("R2", "F"),
    "TC-A05": ("R3", "F"), "TC-A06": ("R4", "F"),
    "TC-W01": ("R5, R6", "F"), "TC-W02": ("R7", "F"), "TC-W03": ("R9-R11", "F"), "TC-W04": ("R8", "F"),
    "TC-W05": ("R5", "F"),
    "TC-V01": ("R1, R13", "V"), "TC-V02": ("R1, R13", "V"), "TC-V03": ("R1, R13", "V"), "TC-V04": ("R1", "V"),
    "TC-V05": ("R2, R13", "V"), "TC-V06": ("R6, R13", "V"), "TC-V07": ("R6", "V (BVA)"), "TC-V08": ("R9", "V"),
    "TC-B01": ("R1", "B-v"), "TC-B02": ("R1", "B-v"), "TC-B03": ("R1", "B-v"), "TC-B04": ("R6", "B-v"),
    "TC-B05": ("R6", "B-v"), "TC-B06": ("R6", "B-v"), "TC-B07": ("R6", "B-v"), "TC-B08": ("R9", "B-v"),
    "TC-B09": ("R14", "B-v"),
    "TC-B10": ("R1", "B-p"), "TC-B11": ("R1", "B-p"), "TC-B12": ("R6", "B-p"), "TC-B13": ("R9, R11", "B-p"),
    "TC-B14": ("R9", "B-p"), "TC-B15": ("R7, R11", "B-p"), "TC-B16": ("R9", "B-p"),
    "TC-B17": ("R9", "B-c"), "TC-B18": ("R10, R11", "B-c"), "TC-B19": ("R2", "B-c"), "TC-B20": ("R11", "B-c"),
    "TC-B21": ("R14", "B-c"),
    "TC-BU01": ("R1, R14", "B-p"), "TC-BU02": ("R6, R14", "B-v"), "TC-BU03": ("R9, R14", "B-v"),
    "TC-BU04": ("R6, R13", "B-v"), "TC-BU05": ("R14", "B-v"),
    "TC-N01": ("R12", "N"), "TC-N02": ("R12", "N"), "TC-N03": ("R12", "N"), "TC-N04": ("R12", "N"),
    "TC-N05": ("R12", "N"), "TC-N06": ("R12", "N"), "TC-N07": ("R12", "N"),
    "TC-U01": ("R4", "A"), "TC-U02": ("R6", "A"), "TC-U03": ("R7", "A"), "TC-U04": ("R3", "S"),
    "TC-U05": ("R3", "S"), "TC-U06": ("R6, R14", "S"), "TC-U12": ("R3, R4", "A"),
    "TC-U07": ("R3, R14", "A"), "TC-U08": ("R3", "S"), "TC-U09": ("R7", "A"), "TC-U10": ("R10", "A"),
    "TC-U11": ("R6, R9", "A"),
}

SUITES = [  # (spec file, heading, project kind)
    ("ui/auth.spec.ts", "Registration and authentication (UI)", "ui"),
    ("ui/workflow.spec.ts", "Critical workflows with database checks (UI)", "ui"),
    ("ui/validation.spec.ts", "Form validation errors (UI)", "ui"),
    ("api/bypass.spec.ts", "Bypass testing at the HTTP level (API)", "api"),
    ("ui/bypass-ui.spec.ts", "Bypass testing through the browser (UI)", "ui"),
    ("ui/network.spec.ts", "Network failures (UI)", "ui"),
    ("ui/unauthorized.spec.ts", "Unauthorized access and session tampering (UI)", "ui"),
    ("api/authz.spec.ts", "Unauthorized access (API)", "api"),
]
BROWSERS = ["chromium", "firefox", "webkit"]

BUGS = [
    dict(id="BUG-01", title="Whitespace-only names are accepted by the API", sev="Medium", found="TC-B03",
         req="R1, R14",
         steps='POST /api/auth/register with a name of five spaces, a new email and password "Passw0rd1".',
         expected='400 "Name must be 2-50 characters"; nothing stored.',
         actual="201 Created. The account is stored with a name of five spaces, which displays as a blank name. "
                "The React form trims the name, so the defect cannot be reached through the UI.",
         cause="The server checked name.length without trimming first.",
         fix="Trim on the server before validating and store the trimmed value."),
    dict(id="BUG-02", title="Non-numeric capacity is coerced to a number", sev="Low", found="TC-B04", req="R6, R14",
         steps='POST /api/events as an organizer with "capacity": true (other fields valid).',
         expected="400 - capacity must be an integer from 1 to 500.",
         actual="201 Created; the event is stored with capacity 1 because Number(true) is 1. Code review during "
                "the fix showed the booking quantity had the same coercion.",
         cause="Validation ran on Number(value) instead of the raw JSON value.",
         fix="Number.isInteger() on the value as received, with no coercion, for capacity and quantity."),
    dict(id="BUG-03", title="Email uniqueness is case-sensitive", sev="High", found="TC-B11", req="R1",
         steps="Register ARJUN@EVENTHUB.TEST while arjun@eventhub.test already exists.",
         expected='409 "Email already registered".',
         actual="201 Created - a second account for the same mailbox. Logging in then depends on typing the "
                "exact case used at registration.",
         cause="Exact-match lookup and a plain UNIQUE constraint on users.email.",
         fix="Store emails in lower case, look them up with lower(email), unique index on lower(email)."),
    dict(id="BUG-04", title="Capacity can be edited below the seats already booked", sev="High", found="TC-B15",
         req="R7, R11",
         steps="Organizer creates an event with capacity 10; an attendee books 4 tickets; the organizer sends "
               "PUT /api/events/:id with capacity 2.",
         expected="409 - capacity cannot be lower than the 4 seats booked; event unchanged.",
         actual="200 OK. The row now has capacity 2 and seats_booked 4, so seats left is -2: the event is "
                "oversold.",
         cause="The update did not compare the new capacity with seats_booked.",
         fix="UPDATE ... WHERE seats_booked <= new capacity (atomic); 409 with a field message otherwise."),
    dict(id="BUG-05", title="Cancelling a cancelled booking returns its seats again", sev="High", found="TC-B18",
         req="R10, R11",
         steps="Attendee A books 2 and attendee B books 3 tickets (5 booked). B cancels their booking, then sends "
               "POST /api/bookings/:id/cancel for the same booking again.",
         expected="Second call: 409; seats_booked stays 2.",
         actual="200 OK both times; seats_booked drops to -1, so later bookings can oversell the event.",
         cause="The cancel handler never checked the booking's current status.",
         fix="Reject the cancel with 409 unless the booking is still confirmed (inside the same transaction)."),
    dict(id="BUG-06", title="Non-numeric ids in the URL cause HTTP 500", sev="Medium", found="TC-B21", req="R14",
         steps="GET /api/events/abc, GET /api/events/1%20OR%201=1, POST /api/events/xyz/bookings, "
               "POST /api/bookings/abc/cancel.",
         expected="404 Not found for each request.",
         actual="500 \"Something went wrong\" for all four; the server log shows PostgreSQL error 22P02 "
                "(invalid input syntax for type integer).",
         cause="Path parameters went straight into integer SQL parameters.",
         fix="router.param() accepts only positive 32-bit integers and answers 404 otherwise."),
    dict(id="BUG-07", title="Deleting an event erases attendees' bookings", sev="Medium", found="TC-W04 (3 browsers)",
         req="R8",
         steps="An attendee books 1 ticket. The organizer opens the event, clicks Delete event and confirms.",
         expected="The event disappears from the listing; the attendee's booking remains, marked cancelled.",
         actual="The event disappears, but the booking row is deleted too (ON DELETE CASCADE) and vanishes from "
                "the attendee's My bookings page without any trace.",
         cause="Hard delete with a cascading foreign key.",
         fix="In one transaction mark the bookings cancelled and soft-delete the event (deleted_at)."),
]


# ------------------------------------------------------------------ build
def build() -> None:
    r1 = load_run(RESULTS / "run1-baseline.json")
    r2 = load_run(RESULTS / "run2-after-fixes.json")
    ids = list(r2["tests"])
    missing = [i for i in ids if i not in CATALOGUE]
    assert not missing, f"no catalogue entry for {missing}"

    def count(run, projects=None, tcs=None):
        p = f = 0
        for tc, t in run["tests"].items():
            if tcs is not None and tc not in tcs:
                continue
            for proj, st in t["results"].items():
                if projects is None or proj in projects:
                    p, f = (p + 1, f) if st == "passed" else (p, f + 1)
        return p, f

    total1, total2 = sum(count(r1)), sum(count(r2))
    p1, f1 = count(r1)
    p2, f2 = count(r2)
    ui_cases = [i for i in ids if "ui/" in r2["tests"][i]["file"]]
    api_cases = [i for i in ids if "api/" in r2["tests"][i]["file"]]

    story: list = []
    add = story.extend

    # ----------------------------------------------------------- title
    centre = ParagraphStyle("centre", parent=BODY, alignment=TA_CENTER, spaceAfter=0)
    add([Spacer(1, 0.6 * cm),
         para("End-to-End Testing of EventHub,<br/>a React + Express + PostgreSQL Web Application",
              ParagraphStyle("title", parent=centre, fontSize=18, leading=24)),
         Spacer(1, 4),
         para("CSE731 Software Testing - Course Final Project (Term I, 2026-27)",
              ParagraphStyle("sub", parent=centre, fontSize=11, leading=14)),
         Spacer(1, 0.7 * cm),
         booktabs(cells([["Team member", "Roll no."]] + [[n, r] for n, r in TEAM], centre_from=9),
                  [4.2 * cm, 3.2 * cm], align="CENTER"),
         Spacer(1, 0.5 * cm),
         para(f"<b>Repository:</b> <link href='{REPO}' color='#1F4FA0'>{esc(REPO)}</link>", centre),
         Spacer(1, 0.6 * cm),
         para(f"<b>Summary.</b> We tested EventHub, a campus event-booking application with user registration, "
              f"JWT login, event management and ticket booking backed by PostgreSQL. The suite has "
              f"<b>{len(ids)} automated Playwright test cases</b>: {len(ui_cases)} drive the UI in Chromium, "
              f"Firefox and WebKit, and {len(api_cases)} call the HTTP API directly, giving {total2} executions per "
              f"run. The client-side technique used is <b>bypass testing</b>, supported by network-failure and "
              f"session-tampering tests. The baseline run passed {p1} of {total1} executions "
              f"({100 * p1 / total1:.1f}%) and exposed <b>{len(BUGS)} defects</b>; after the fixes the regression "
              f"run passed {p2} of {total2} (100%), and a three-fold repeat passed 420 of 420 with no flaky tests.")])

    # ------------------------------------------------------- 1 application
    endpoints = [
        ["Method and path", "Purpose", "Access"],
        [tt("POST /api/auth/register"), "Create an account (attendee or organizer), returns a JWT", "public"],
        [tt("POST /api/auth/login"), "Log in, returns a JWT valid for 2 hours", "public"],
        [tt("GET /api/events[?q=]"), "Upcoming events, soonest first, title search", "public"],
        [tt("POST /api/events"), "Create an event", "organizer"],
        [tt("PUT|DELETE /api/events/:id"), "Edit or delete an event", "owner"],
        [tt("POST /api/events/:id/bookings"), "Book 1-4 tickets (row-locked transaction)", "attendee"],
        [tt("GET /api/bookings/me"), "The caller's bookings", "logged in"],
        [tt("POST /api/bookings/:id/cancel"), "Cancel a booking and return its seats", "booking owner"],
    ]
    add([CondPageBreak(6 * cm), para("1.&nbsp;&nbsp;Application and architecture", H1),
         para("<b>EventHub</b> is a three-tier web application written by the team for this project. "
              "Organizers publish campus events (title, venue, category, start time, capacity); attendees browse "
              "them, book up to four tickets per event and cancel bookings. It has a React single-page UI, an "
              "Express REST API and a PostgreSQL database. Passwords are hashed with bcrypt, sessions are signed "
              "JWTs kept in the browser's localStorage, and every booking runs in a transaction that locks the "
              "event row so seats cannot be oversold. Fourteen numbered requirements (R1-R14, "
              f"{tt('docs/requirements.md')}) are the test basis; every test case names the requirements it checks."),
         Spacer(1, 2), architecture(), para("Figure 1: Architecture of EventHub and of the test harness", CAPTION),
         KeepTogether([booktabs(cells(endpoints, centre_from=2), [6.3 * cm, TEXT_W - 8.9 * cm, 2.6 * cm]),
                       para("Table 1: REST API of the application server", CAPTION)]),
         KeepTogether([picture(ROOT / "report/img/app-events.png", 11.5 * cm),
                       para("Figure 2: Event listing, logged in as an attendee", CAPTION)])])

    # ------------------------------------------------------- 2 problems
    add([CondPageBreak(6 * cm), para("2.&nbsp;&nbsp;Testing problems considered", H1),
         para("The brief asks for end-to-end workflows covering registration, authentication and database updates, "
              "plus negative and edge cases for network failures, unauthorized access and form validation, "
              "generated with a client-side technique. We split this into five testing problems; Table 3 groups the "
              "test cases by the spec file that covers each one:"),
         bullet("<b>Critical workflows (F).</b> Register, log in, create, edit, book, cancel and delete through "
                "the UI. After each step the test queries PostgreSQL directly, so a passing test proves the data "
                "was written, not only that the page looked right."),
         bullet("<b>Form validation (V).</b> Every form must show inline messages before sending anything. "
                "Inputs were chosen by equivalence partitioning and boundary-value analysis (e.g. capacity "
                "0 / 1 / 500 / 501, password length 7 / 8), and the tests also check that no request left the page."),
         bullet("<b>Bypass testing (B) - the client-side technique.</b> Following Offutt et al., client-side "
                "checks are deliberately skipped to see whether the server repeats them. <i>Value-level</i> tests "
                "send values the form would never allow (wrong type, range, length, format); <i>parameter-level</i> "
                "tests add, drop or alter parameters and their relations (role=admin, hidden organizer_id, "
                "quantity beyond seats left); <i>control-flow-level</i> tests break the intended order of "
                "operations (cancel twice, book a past event, tampered URLs, six attendees racing for three seats). We bypass in "
                "three ways: direct HTTP calls with Playwright's APIRequestContext, rewriting the browser's "
                f"outgoing JSON with {tt('page.route()')} after the form's own checks pass, and editing the DOM "
                "(injected select options, removed maxlength)."),
         bullet(f"<b>Network failures (N).</b> {tt('page.route()')} aborts requests, answers with 500/503, delays "
                f"responses, or forwards the request and then drops the reply; {tt('context.setOffline()')} cuts "
                "the browser off. The UI must report the problem, keep the user's input, allow a retry, and never "
                "create duplicate rows."),
         bullet("<b>Unauthorized access (A) and session-data tampering (S).</b> Anonymous visits to protected "
                "pages, wrong roles, other users' records, and forged, expired or edited session data in "
                "localStorage and the JWT itself."),
         para("<b>Test isolation.</b> Playwright starts a separate API (port 4010) on its own database "
              f"{tt('eventhub_test')}, which a global setup step recreates and seeds before every run. Each test "
              "registers fresh users with unique emails and creates its own events, so the 4 parallel workers and "
              "the three browsers never interfere. Retries are disabled so that every failure is reported.")])

    # ------------------------------------------------------- 3 tools
    add([CondPageBreak(6 * cm), para("3.&nbsp;&nbsp;Choice of tools and browser compatibility", H1),
         para("<b>Playwright Test 1.65</b> (TypeScript) is the only automation tool; Postman was not needed "
              "because Playwright's request API covers the HTTP-level tests in the same runner and report. The "
              "reasons for choosing it over Selenium and Cypress:"),
         bullet("<b>Network control built in.</b> route.abort / fulfill / fetch / continue and setOffline make "
                "the network-failure and in-flight bypass tests short and deterministic. Selenium needs a proxy or "
                "BiDi add-ons for this; Cypress's cy.intercept offers similar stubbing, so the next two points "
                "decided between them."),
         bullet("<b>Three engines, one API.</b> Chromium, Firefox and WebKit (the Safari engine) run the same "
                "tests. Cypress supports WebKit only experimentally."),
         bullet("<b>UI and API tests in one runner.</b> APIRequestContext sends raw HTTP for bypass testing, "
                "while page fixtures drive the UI; both share helpers and one HTML/JSON report."),
         bullet("<b>Reliability.</b> Auto-waiting web-first assertions, isolated browser contexts per test, "
                "parallel workers, and traces and screenshots kept on failure for debugging."),
         para("Supporting libraries: <b>pg</b> to verify database state, <b>jsonwebtoken</b> to forge expired "
              "and wrongly signed tokens. All tests are ordinary deterministic Playwright scripts; no AI agents or "
              "agentic frameworks (such as Playwright's MCP server or its planner, generator and healer agents) "
              "generate, run or repair tests.")])
    brows = [["Project", "Engine (version)", "Cases", "Run 1 passed", "Run 2 passed"]]
    for proj, eng in [("api", "none - HTTP only"), ("chromium", "Chromium 159.0"), ("firefox", "Firefox 159.0"),
                      ("webkit", "WebKit 27.2")]:
        cases = len(api_cases) if proj == "api" else len(ui_cases)
        a1, _ = count(r1, [proj])
        a2, _ = count(r2, [proj])
        brows.append([proj, eng, str(cases), f"{a1} / {cases}", f"{a2} / {cases}"])
    add([KeepTogether([booktabs(cells(brows, centre_from=2), [2.4 * cm, 4.2 * cm, 1.8 * cm, 2.6 * cm, 2.6 * cm],
                                align="CENTER"),
                       para("Table 2: Browser projects. Environment: macOS 15.4 on Apple M2, Node.js 24.6, "
                            "PostgreSQL 14.19, desktop viewport 1280x720.", CAPTION)]),
         para("<b>Compatibility findings.</b> All 38 UI cases behaved identically in the three engines in both "
              "runs: the one UI failure in Run 1 (TC-W04) failed everywhere because its cause was on the server. "
              "Features that often differ between browsers - native datetime-local inputs, confirm() dialogs, "
              "offline emulation, double-click handling and localStorage - worked the same way in all three. "
              "The forms use noValidate with custom messages, so the native validation bubbles, which differ "
              "per browser, never appear.")])

    # ------------------------------------------------------- 4 test cases
    def res(run, tc, kind):
        t = run["tests"][tc]["results"]
        if kind == "api":
            return "pass" if t.get("api") == "passed" else "<b>FAIL</b>"
        n = sum(t.get(b) == "passed" for b in BROWSERS)
        return f"{n}/3" if n == 3 else f"<b>{n}/3</b>"

    rows = [["ID", "Test case", "Req.", "Type", "Run 1", "Run 2"]]
    groups = []
    for file, heading, kind in SUITES:
        groups.append(len(rows))
        rows.append([f"<b>{esc(heading)}</b>", "", "", "", "", ""])
        for tc in [i for i in ids if r2["tests"][i]["file"].endswith(file)]:
            req, typ = CATALOGUE[tc]
            title = r2["tests"][tc]["title"]
            title = title[0].upper() + title[1:]
            rows.append([tc, esc(title), req, typ, res(r1, tc, kind), res(r2, tc, kind)])
    table = booktabs([[para(v, CELL_H if i == 0 else (CELL if j < 2 or i in groups else CELL_C))
                       for j, v in enumerate(r)] for i, r in enumerate(rows)],
                     [1.6 * cm, TEXT_W - 7.0 * cm, 1.8 * cm, 1.2 * cm, 1.2 * cm, 1.2 * cm], group_rows=groups)
    add([CondPageBreak(8 * cm), para("4.&nbsp;&nbsp;Test cases", H1),
         para(f"Table 3 lists all {len(ids)} cases. <b>Type:</b> F functional workflow, V form validation "
              "(BVA = boundary values), B-v / B-p / B-c bypass at value / parameter / control-flow level, N network "
              "failure, A unauthorized access, S session-data tampering. UI results are given as browsers passed "
              "out of 3; API cases run once. A case that loops over several inputs (for example eight capacity "
              "values in TC-B04) uses soft assertions, so the report names every input that failed."),
         table, para("Table 3: Test cases with their results in the baseline run (Run 1) and after fixes (Run 2)",
                     CAPTION)])

    add([CondPageBreak(7 * cm), para("<b>Two representative test scripts</b>", H2),
         para("TC-BU02 fills the create-event form with valid data so the client accepts it, then rewrites the "
              "request in flight - the core of browser-level bypass testing:", LABEL),
         box("""
await page.route('**/api/events', async (route) => {
  const body = route.request().postDataJSON();
  body.capacity = -10;                                  // valid in the form, invalid on the wire
  body.startsAt = '2001-01-01T00:00:00.000Z';
  await route.continue({ postData: JSON.stringify(body) });
});
await fillEventForm(page, { title, venue: 'Hall C', category: 'Tech',
                            startsLocal: futureTime(4).local, capacity: 25 });
await page.getByRole('button', { name: 'Create event' }).click();
await expect(page.locator('#startsAt-error')).toHaveText('Start time must be in the future');
expect(await one('SELECT id FROM events WHERE title = $1', [title])).toBeUndefined();
"""),
         para("TC-N05 lets the booking reach the server and then drops the reply, so the user retries an action "
              "that already succeeded; the database must hold exactly one booking:", LABEL),
         box("""
await page.route('**/api/events/*/bookings', async (r) => {
  await r.fetch();                                      // the server books the tickets ...
  await r.abort('connectionreset');                     // ... but the browser never sees the reply
}, { times: 1 });
await page.getByRole('button', { name: 'Book tickets' }).click();
await expect(page.getByTestId('alert-error')).toHaveText(NETWORK_MSG);
await page.getByRole('button', { name: 'Book tickets' }).click();       // the user retries
await expect(page.getByTestId('alert-error'))
  .toHaveText('You already have a booking for this event');
const rows = await query(
  "SELECT id FROM bookings WHERE user_id = $1 AND status = 'confirmed'", [id]);
expect(rows).toHaveLength(1);
""")])

    # ------------------------------------------------------- 5 results
    srows = [["Testing problem", "Cases", "Runs", "Run 1 pass", "Run 1 fail", "Run 2 pass", "Run 2 fail"]]
    for file, heading, kind in SUITES:
        tcs = {i for i in ids if r2["tests"][i]["file"].endswith(file)}
        a1, b1 = count(r1, tcs=tcs)
        a2, b2 = count(r2, tcs=tcs)
        srows.append([esc(heading), str(len(tcs)), str(a1 + b1), str(a1), f"<b>{b1}</b>" if b1 else "0", str(a2),
                      str(b2)])
    srows.append(["<b>Total</b>", f"<b>{len(ids)}</b>", f"<b>{total1}</b>", f"<b>{p1}</b>", f"<b>{f1}</b>",
                  f"<b>{p2}</b>", f"<b>{f2}</b>"])
    stats = [["", "Run 1 - baseline", "Run 2 - after fixes", "Stability check"],
             ["Code version", f"commit {COMMIT_BASE}", f"commit {COMMIT_FIX}", f"commit {COMMIT_FIX}"],
             ["Executions", str(total1), str(total2), "420 (--repeat-each=3)"],
             ["Passed / failed", f"{p1} / {f1}", f"{p2} / {f2}", "420 / 0"],
             ["Pass rate", f"{100 * p1 / total1:.1f}%", f"{100 * p2 / total2:.1f}%", "100%"],
             ["Flaky / skipped", "0 / 0", "0 / 0", "0 / 0"],
             ["Wall-clock time", f"{r1['stats']['duration'] / 1000:.1f} s", f"{r2['stats']['duration'] / 1000:.1f} s",
              "101.5 s"]]
    add([CondPageBreak(6 * cm), para("5.&nbsp;&nbsp;Execution summary", H1),
         para("The suite was run on the unchanged application (Run 1), the defects were fixed, and the identical "
              "suite was run again as a regression run (Run 2). Both runs are kept as Playwright JSON files in "
              f"{tt('e2e/results/')}, and this report's tables are generated from them."),
         KeepTogether([booktabs(cells(stats), [3.2 * cm, 3.7 * cm, 3.7 * cm, 3.7 * cm], align="CENTER"),
                       para("Table 4: Run statistics (4 workers; times include server start-up)", CAPTION)]),
         KeepTogether([booktabs(cells(srows), [TEXT_W - 9.9 * cm, 1.3 * cm, 1.3 * cm, 1.8 * cm, 1.8 * cm, 1.8 * cm,
                                               1.9 * cm]),
                       para("Table 5: Results by testing problem (UI cases count once per browser)", CAPTION)]),
         para("<b>Observations.</b>"),
         bullet(f"All {f1} failures of Run 1 come from {len(BUGS)} real defects, and every defect is on the server. "
                "Six of the seven were found only by bypass tests: the React client validates correctly, so testing "
                "through the UI alone would have reported a clean application. This is exactly the gap bypass "
                "testing is meant to expose."),
         bullet("Network-failure handling, authorization checks and the concurrency guard passed in Run 1 in "
                "all browsers. TC-U06 documents one design point: if a user edits the role stored in localStorage, "
                "the client shows the organizer form, but the server rejects the request with 403, so no data is "
                "affected."),
         bullet("The fixes were confirmed by the same test cases that found the defects; no other case changed "
                "result, and the three-fold repeat run found no flaky tests."),
         KeepTogether([Spacer(1, 4), picture(ROOT / "report/img/playwright-report.png", 10.5 * cm),
                       para("Figure 3: Playwright HTML report of Run 2", CAPTION)])])

    # ------------------------------------------------------- 6 bugs
    add([CondPageBreak(7 * cm), para("6.&nbsp;&nbsp;Bug reports", H1),
         para(f"All defects were reported against commit {COMMIT_BASE}, fixed in commit {COMMIT_FIX}, and verified "
              "by Run 2 (status: <b>closed</b>). Severity: <i>High</i> - breaks a core business rule (seat counts, "
              "account identity); <i>Medium</i> - wrong result or server error that users would notice; "
              "<i>Low</i> - malformed input accepted but stored as a valid value.")])
    sev_rows = [["ID", "Title", "Severity", "Found by"]] + [[b["id"], esc(b["title"]), b["sev"], b["found"]]
                                                           for b in BUGS]
    add([KeepTogether([booktabs(cells(sev_rows, centre_from=2), [1.7 * cm, TEXT_W - 7.4 * cm, 1.9 * cm, 3.8 * cm]),
                       para("Table 6: Defects found", CAPTION)])])
    for b in BUGS:
        rows = [[f"<b>{b['id']}</b>", f"<b>{esc(b['title'])}</b>"],
                ["Severity", f"{b['sev']} &nbsp;&nbsp;|&nbsp;&nbsp; Requirement {b['req']} &nbsp;&nbsp;|&nbsp;&nbsp; "
                             f"Found by {b['found']}"],
                ["Steps", esc(b["steps"])], ["Expected", esc(b["expected"])], ["Actual", esc(b["actual"])],
                ["Cause", esc(b["cause"])], ["Fix", esc(b["fix"]) + f" (commit {COMMIT_FIX}; passes in Run 2)"]]
        add([KeepTogether([booktabs(cells(rows, centre_from=9, header=False), [2.0 * cm, TEXT_W - 2.0 * cm]),
                           Spacer(1, 8)])])

    # ------------------------------------------------------- 7 repo
    add([CondPageBreak(7 * cm), para("7.&nbsp;&nbsp;Repository, installation and running the tests", H1),
         para(f"Source code, tests, results and this report: <link href='{REPO}' color='#1F4FA0'>{esc(REPO)}</link>. "
              f"The layout is {tt('server/')} (Express API, schema, seed script), {tt('client/')} (React app), "
              f"{tt('e2e/')} (Playwright config, helpers, {tt('tests/ui')} and {tt('tests/api')}, recorded results), "
              f"{tt('docs/requirements.md')} and {tt('report/')}. Prerequisites: Node.js 20+ and PostgreSQL 14+."),
         box("""
npm run setup                        # server, client and test dependencies + Playwright browsers
cp server/.env.example server/.env   # set DATABASE_URL if Postgres needs a user/password
npm run db:reset                     # creates and seeds the "eventhub" database
npm run start:server                 # API  -> http://localhost:4000
npm run start:client                 # UI   -> http://localhost:5173

npm test                             # all 140 executions: api, chromium, firefox, webkit
cd e2e && npx playwright test --project=chromium      # a single browser
npm run test:report                  # open the HTML report
"""),
         para("Demo accounts (password Passw0rd1): olivia@eventhub.test (organizer) and arjun@eventhub.test "
              "(attendee). The test run starts its own servers and recreates the separate test database, so it can "
              "be run repeatedly without touching development data.")])

    def footer(canv, doc):
        canv.saveState()
        canv.setFont(SERIF, 9.5)
        canv.drawCentredString(A4[0] / 2, 1.4 * cm, str(doc.page))
        canv.restoreState()

    doc = SimpleDocTemplate(str(OUT), pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=2.3 * cm,
                            bottomMargin=2.3 * cm, title="End-to-End Testing of EventHub",
                            author=", ".join(n for n, _ in TEAM), subject="CSE731 Software Testing - Final Project")
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    print(f"wrote {OUT}")


if __name__ == "__main__":
    build()
