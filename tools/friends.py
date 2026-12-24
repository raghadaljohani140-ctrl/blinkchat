#!/usr/bin/env python3
"""The app for the owner's friends. GitHub runs this (.github/workflows/friends.yml), and it is safe to run again at any time: a TestFlight group
with a public link, the words Apple and the testers read, the newest build in it, and that build sent to Apple's beta review. It never publishes
to the App Store. The logs of a public repository are public: names, addresses, numbers and passwords are never printed, only which of them are
missing, and the link is printed sealed."""
import base64
import os
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone  # noqa: E402
from phone import asc  # noqa: E402

GROUP, SITE, LANG = "الأصدقاء", "https://blinkchat.duckdns.org", "ar-SA"
ABOUT = ("بلينك شات: صوّر وأرسل لأصدقائك لقطات تختفي، وكلمهم صوت وفيديو، وشوف بلينكسات الناس في اكسبلور. "
         "هذه نسخة تجريبية: جرّب كل شي، وأي خطأ يطلع لك صوّر الشاشة وأرسلها من TestFlight.")
ABOUT_EN = ("BLINKCHAT: take photos and videos that disappear, chat and call your friends, and watch what people post in Explore. The app is in Arabic. "
            "This is a test version: if something goes wrong, take a screenshot and send it from TestFlight.")
NEWS = ("شكل جديد للتطبيق كله، وقسم «حولك»: عروض المحلات القريبة على الخريطة بأيامها وساعاتها. والحساب الجديد يلقى ترحيب ولقطة أولى. جرّب التصوير والمحادثات والمكالمات واكسبلور. "
        "أي شي ما يضبط أو شكله غلط: اكتبه في محادثة «فريق بلينك»، أو لقطة شاشة ثم «إرسال ملاحظات».")
NOTES = ("BLINKCHAT is an Arabic (right-to-left) social app: photos and videos that disappear, chat, voice and video calls, public posts in Explore. "
         "The screens are in Arabic. Please sign in with the account given here. Reporting and blocking: hold a post, a comment or a message, or open a "
         "profile and touch the three dots. Deleting the account: profile, settings, account. The camera, microphone and notifications are asked for when "
         "they are first needed.")
PUB = """-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmWZVSQbiMZyXrtiUb3V+
ldU/kkCs1Oz0CiPc8z5II9xjrJd/PAYxhw3pNieVb/KVS1ZQ/zm8w2pZgwQWxVsf
6pVFf7cKCwwEkrliNuTe8vBOYCqpFFyAItVdDXdpm+rbNEdX//dhRXPTZn43QLSX
BXDMgpcoHYrkMp59MCm32kNKrc37IAq/OP4rtXFwC/lgWqPzPWN+1rKR30zIra/G
Og8FjKfCIT0v7iJTt+LQ7oT9Bc2rKYylY5Nwy6DSGWLYMr1wxCP5Xu+Pw3xLFa+X
5VFAb9gZNxVBScG+vsWOa6JaTL/ZR4KZqs09m0+nDSHyT1Eqdrn2loh7suZX+7wr
9QIDAQAB
-----END PUBLIC KEY-----
"""


def seal(text):
    """Only whoever has the other half of the key can read it."""
    with tempfile.NamedTemporaryFile("w") as k:
        k.write(PUB)
        k.flush()
        out = subprocess.run(["openssl", "pkeyutl", "-encrypt", "-pubin", "-inkey", k.name, "-pkeyopt", "rsa_padding_mode:oaep"],
                             input=text.encode(), stdout=subprocess.PIPE, check=True).stdout
    return base64.b64encode(out).decode()


def hide(*values):
    """The log is public: whatever belongs to the owner or the reviewer's account is starred out in it."""
    for v in values:
        if len((v or "").strip()) > 2:
            print("::add-mask::" + v.strip(), flush=True)


def words(tok, app):
    """What testers read before they install, and what Apple's reviewer needs. It fills in what is empty and never changes what the owner wrote.
    Returns what only the owner can fill in."""
    me = asc.call(tok, "users?filter[roles]=ACCOUNT_HOLDER&limit=1")["data"][0]["attributes"]
    hide(me["username"], me.get("firstName"), me.get("lastName"))
    d = asc.call(tok, "apps/%s/betaAppReviewDetail" % app)["data"]
    a, new = d["attributes"], {}
    hide(*[a.get(k) for k in ("contactPhone", "contactFirstName", "contactLastName", "contactEmail", "demoAccountName", "demoAccountPassword")])
    for k, v in (("contactFirstName", me.get("firstName")), ("contactLastName", me.get("lastName")), ("contactEmail", me["username"]), ("notes", NOTES)):
        if not (a.get(k) or "").strip() and v:
            new[k] = v
    if not a.get("demoAccountRequired"):
        new["demoAccountRequired"] = True
    if new:
        r = asc.call(tok, "betaAppReviewDetails/" + d["id"], {"data": {"type": "betaAppReviewDetails", "id": d["id"], "attributes": new}}, method="PATCH", ok=(400, 409, 422))
        print("for the reviewer: %s %s" % (", ".join(new), "written" if r is not None else "NOT accepted yet"))
    have = {k for k, v in {**a, **new}.items() if (v.strip() if isinstance(v, str) else v)}
    loc = {x["attributes"]["locale"]: x for x in asc.call(tok, "apps/%s/betaAppLocalizations?limit=50" % app).get("data", [])}
    first = asc.call(tok, "apps/" + app)["data"]["attributes"].get("primaryLocale") or LANG
    mail = next((x["attributes"]["feedbackEmail"].strip() for x in loc.values() if (x["attributes"].get("feedbackEmail") or "").strip()), "")
    hide(mail)
    for lang in dict.fromkeys((first, LANG, *loc)):  # the page may open in the app's main language: whichever he writes his e-mail in, it counts for all
        text = {"description": ABOUT if lang.startswith("ar") else ABOUT_EN, "privacyPolicyUrl": SITE + "/privacy", "marketingUrl": SITE, **({"feedbackEmail": mail} if mail else {})}
        one = loc.get(lang)
        if one is None:
            asc.call(tok, "betaAppLocalizations", {"data": {"type": "betaAppLocalizations", "attributes": {"locale": lang, **text},
                     "relationships": {"app": {"data": {"type": "apps", "id": app}}}}})
            print("the words for testers in %s: written" % lang)
            continue
        gaps = {k: v for k, v in text.items() if not (one["attributes"].get(k) or "").strip()}
        if gaps:
            asc.call(tok, "betaAppLocalizations/" + one["id"], {"data": {"type": "betaAppLocalizations", "id": one["id"], "attributes": gaps}}, method="PATCH")
            print("the words for testers in %s: filled in %s" % (lang, ", ".join(gaps)))
    print("main language: %s; languages with words: %s" % (first, ", ".join(sorted({*loc, first, LANG}))))
    miss = [n for k, n in (("contactPhone", "phone number"), ("contactFirstName", "first name"), ("contactLastName", "last name"), ("contactEmail", "e-mail"),
                           ("demoAccountName", "reviewer's user name"), ("demoAccountPassword", "reviewer's password")) if k not in have]
    if not mail:
        miss.append("feedback e-mail")
    name = (a.get("demoAccountName") or "").strip().lower()
    if name and name != "apple.review":  # nobody's own account goes to a reviewer, least of all the owner's
        miss.append("the reviewer's own account (another user name is written there)")
    return miss


def newest(tok, app):
    r = asc.call(tok, "builds?filter[app]=%s&filter[processingState]=VALID&filter[expired]=false&sort=-uploadedDate&limit=1&include=buildBetaDetail" % app)
    b = (r.get("data") or [None])[0]
    if not b:
        raise SystemExit("::error::There is no build in TestFlight yet")
    state = next((x["attributes"].get("externalBuildState") for x in r.get("included", []) if x["type"] == "buildBetaDetails"), None)
    print("newest build: %s, for outside testers: %s" % (b["attributes"]["version"], state))
    return b, state


def group(tok, app, build):
    g = next((x for x in asc.call(tok, "apps/%s/betaGroups?limit=200" % app).get("data", []) if not x["attributes"].get("isInternalGroup") and x["attributes"]["name"] == GROUP), None)
    if g is None:
        base = {"name": GROUP, "feedbackEnabled": True}
        for extra in ({"publicLinkEnabled": True, "publicLinkLimitEnabled": False}, {}):
            r = asc.call(tok, "betaGroups", {"data": {"type": "betaGroups", "attributes": {**base, **extra}, "relationships": {"app": {"data": {"type": "apps", "id": app}}}}}, ok=(400, 409, 422))
            if r:
                g = r["data"]
                break
        if g is None:
            raise SystemExit("::error::Apple did not accept the group")
        print("made the group for friends")
    if not any(x["id"] == build["id"] for x in asc.call(tok, "betaGroups/%s/builds?limit=200" % g["id"]).get("data", [])):
        r = asc.call(tok, "betaGroups/%s/relationships/builds" % g["id"], {"data": [{"type": "builds", "id": build["id"]}]}, ok=(400, 409, 422))
        print("build %s %s" % (build["attributes"]["version"], "is in the group" if r is not None else "is NOT in the group yet"))
    if not g["attributes"].get("publicLinkEnabled"):
        r = asc.call(tok, "betaGroups/" + g["id"], {"data": {"type": "betaGroups", "id": g["id"], "attributes": {"publicLinkEnabled": True, "publicLinkLimitEnabled": False}}}, method="PATCH", ok=(400, 409, 422))
        g = r["data"] if r else g
    a = asc.call(tok, "betaGroups/" + g["id"])["data"]["attributes"]
    print("public link: %s" % ("on" if a.get("publicLinkEnabled") else "off"))
    if a.get("publicLink"):
        print("::notice title=link::" + seal(a["publicLink"]))
    return g


def news(tok, build):
    have = {x["attributes"]["locale"]: x for x in asc.call(tok, "builds/%s/betaBuildLocalizations?limit=50" % build["id"]).get("data", [])}
    if LANG in have:
        if have[LANG]["attributes"].get("whatsNew") != NEWS:
            asc.call(tok, "betaBuildLocalizations/" + have[LANG]["id"], {"data": {"type": "betaBuildLocalizations", "id": have[LANG]["id"], "attributes": {"whatsNew": NEWS}}}, method="PATCH")
    else:
        asc.call(tok, "betaBuildLocalizations", {"data": {"type": "betaBuildLocalizations", "attributes": {"locale": LANG, "whatsNew": NEWS}, "relationships": {"build": {"data": {"type": "builds", "id": build["id"]}}}}})


def send(tok, build):
    """To Apple's beta review; most often it takes less than a day or two."""
    r = asc.call(tok, "betaAppReviewSubmissions", {"data": {"type": "betaAppReviewSubmissions", "relationships": {"build": {"data": {"type": "builds", "id": build["id"]}}}}}, ok=(400, 409, 422))
    print("::notice title=review::" + ("sent to Apple: " + r["data"]["attributes"].get("betaReviewState", "?") if r else "Apple did not take it, see above"))
    return bool(r)


if __name__ == "__main__":
    with phone.key():
        t = asc.token()
        a = phone.the_app(t)
        if os.environ.get("LOOK") == "1":  # only asks Apple how it stands, and changes nothing
            r = asc.call(t, "builds?filter[app]=%s&filter[expired]=false&sort=-uploadedDate&limit=4&include=buildBetaDetail,betaAppReviewSubmission" % a)
            inc = {(x["type"], x["id"]): x["attributes"] for x in r.get("included", [])}
            for x in r.get("data", []):
                rel = {k: (v.get("data") or {}) for k, v in x.get("relationships", {}).items()}
                get = lambda k: inc.get((rel.get(k, {}).get("type"), rel.get(k, {}).get("id")), {})
                print("::notice title=build %s::%s; outside testers: %s; review: %s" % (x["attributes"]["version"], x["attributes"]["processingState"],
                      get("buildBetaDetail").get("externalBuildState"), get("betaAppReviewSubmission").get("betaReviewState")) + "; tells testers by itself: %s; inside: %s" % (get("buildBetaDetail").get("autoNotifyEnabled"), get("buildBetaDetail").get("internalBuildState")))
            for g in asc.call(t, "apps/%s/betaGroups?limit=50" % a).get("data", []):
                bl = [x["attributes"]["version"] for x in asc.call(t, "betaGroups/%s/builds?limit=20" % g["id"]).get("data", [])]
                n = asc.call(t, "betaGroups/%s/betaTesters?limit=1" % g["id"]).get("meta", {}).get("paging", {}).get("total")
                print("::notice title=group::%s; inside: %s; link on: %s; builds: %s; testers: %s" % ("friends" if g["attributes"]["name"] == GROUP else "other", g["attributes"].get("isInternalGroup"), g["attributes"].get("publicLinkEnabled"), ",".join(bl), n))
            sys.exit(0)
        print("::notice title=app::" + a)
        missing = words(t, a)
        b, st = newest(t, a)
        news(t, b)
        group(t, a, b)
        if st == "READY_FOR_BETA_SUBMISSION" and os.environ.get("SEND") == "1":
            if missing:
                print("::notice title=missing::only the owner can fill in: " + ", ".join(missing))
            else:
                send(t, b)
                time.sleep(4)
                newest(t, a)
        else:
            print("::notice title=state::%s%s" % (st, "; missing: " + ", ".join(missing) if missing else ""))
