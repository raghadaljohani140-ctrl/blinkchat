#!/usr/bin/env python3
"""The app on the owner's phone. GitHub runs this (.github/workflows/phone.yml), and it is safe to run again at any time:
an internal TestFlight group that gets every build by itself, with the owner of the Apple account in it and nobody else. No review by
Apple, no public link. Then it waits until Apple has prepared the newest build and says so.
The logs of a public repository are public, so the owner's name and address are masked in them."""
import contextlib
import os
import sys
import tempfile
import time
import urllib.parse

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "ios"))
import asc  # noqa: E402

WAIT, STEP = int(os.environ.get("WAIT_MIN", "45")) * 60, int(os.environ.get("STEP_S", "30"))


def the_app(tok):
    q = "apps?filter[bundleId]=%s&limit=50" % urllib.parse.quote(asc.IDENT)
    for x in asc.call(tok, q).get("data", []):
        if x["attributes"]["bundleId"] == asc.IDENT:
            return x["id"]
    raise SystemExit("::error::The app is not in App Store Connect yet (Apps, +, New App, Bundle ID %s)." % asc.IDENT)


def owner_tests(tok, app):
    """The group, and the owner in it."""
    group = next((g["id"] for g in asc.call(tok, "apps/%s/betaGroups?limit=200" % app).get("data", [])
                  if g["attributes"].get("isInternalGroup") and g["attributes"].get("hasAccessToAllBuilds")), None)
    if not group:
        group = asc.call(tok, "betaGroups", {"data": {"type": "betaGroups", "attributes": {"name": asc.NAME, "isInternalGroup": True, "hasAccessToAllBuilds": True},
                                             "relationships": {"app": {"data": {"type": "apps", "id": app}}}}})["data"]["id"]
        print("made the internal group", asc.NAME)
    me = asc.call(tok, "users?filter[roles]=ACCOUNT_HOLDER&limit=1")["data"][0]["attributes"]
    for v in (me["username"], me.get("firstName"), me.get("lastName")):
        if len((v or "").strip()) > 2:   # a mask of one letter would only spoil the log
            print("::add-mask::" + v.strip(), flush=True)
    inside = asc.call(tok, "betaGroups/%s/betaTesters?limit=200" % group).get("data", [])
    if any((t["attributes"].get("email") or "").lower() == me["username"].lower() for t in inside):
        print("the owner is in the group already")
        return
    made = asc.call(tok, "betaTesters", {"data": {"type": "betaTesters",
                    "attributes": {"email": me["username"], "firstName": me.get("firstName"), "lastName": me.get("lastName")},
                    "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": group}]}}}}, ok=(409, 422))
    if made is None:   # known to TestFlight from another app of theirs: put that same tester in the group
        known = asc.call(tok, "betaTesters?filter[email]=%s&limit=1" % urllib.parse.quote(me["username"])).get("data", [])
        if not known or asc.call(tok, "betaGroups/%s/relationships/betaTesters" % group, {"data": [{"type": "betaTesters", "id": known[0]["id"]}]}, ok=(409, 422)) is None:
            raise SystemExit("::error::Apple did not let the key add the owner as a tester. By hand: the app, TestFlight, the group %s, Testers, +." % asc.NAME)
    print("the owner is in the group")


def ready(app):
    """Waits for Apple's preparation of the newest build, or of the one named in BUILD."""
    end, said, one = time.time() + WAIT, None, os.environ.get("BUILD", "").strip()
    while True:
        r = asc.call(asc.token(), "builds?filter[app]=%s&sort=-uploadedDate&limit=1&include=buildBetaDetail%s" % (app, "&filter[version]=" + one if one else ""))
        b = (r.get("data") or [None])[0]
        state = b["attributes"].get("processingState") if b else "not listed yet"
        test = next((x["attributes"].get("internalBuildState") for x in r.get("included", []) if x["type"] == "buildBetaDetails"), None)
        now = "build %s: %s, testing: %s" % (b["attributes"].get("version") if b else "?", state, test)
        if now != said:
            print(time.strftime("%H:%M:%S"), now, flush=True)
            said = now
        if state in ("FAILED", "INVALID"):
            raise SystemExit("::error::Apple refused this build (%s). The reason is in Apple's email to the owner." % now)
        if test == "IN_BETA_TESTING":
            print("::notice::On the phone: %s" % now)
            return
        if time.time() > end:
            raise SystemExit("::error::Not ready after %d minutes (%s)" % (WAIT // 60, now))
        time.sleep(STEP)


@contextlib.contextmanager
def key():
    """The key of App Store Connect, out of the repository's secrets and only for as long as it is needed."""
    for v in ("ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_KEY_P8"):
        if not os.environ.get(v, "").strip():
            raise SystemExit("::error::Missing secret: " + v)
        os.environ[v] = os.environ[v].strip()
    with tempfile.NamedTemporaryFile("w", encoding="utf-8") as f:
        f.write(os.environ["ASC_KEY_P8"])
        f.flush()
        os.environ["ASC_KEY_FILE"] = f.name
        yield


if __name__ == "__main__":
    with key():
        t = asc.token()
        a = the_app(t)
        owner_tests(t, a)
        ready(a)
