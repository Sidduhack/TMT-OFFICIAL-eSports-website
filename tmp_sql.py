import json, os, sys, urllib.request, urllib.error

PROJECTS = {
    "IDENTITY": "wluqeblkuycxyovmsmmb",
    "TOURNAMENTS": "cegsnzxjqxqbxpxwzjnt",
    "PAYMENTS": "dopoqsniuzqszhdynkro",
    "CONTENT": "bzvbcocxuzkywigykfnz",
    "AUDIT": "jwsuumahujizgxslldts",
}


def run(project, sql):
    ref = PROJECTS[project]
    token = os.environ[f"SUPABASE_ACCESS_TOKEN_{project}"]
    req = urllib.request.Request(
        f"https://api.supabase.com/v1/projects/{ref}/database/query",
        data=json.dumps({"query": sql}).encode(),
        method="POST",
    )
    req.add_header("authorization", f"Bearer {token}")
    req.add_header("content-type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


if __name__ == "__main__":
    project, path = sys.argv[1], sys.argv[2]
    sql = open(path).read()
    status, body = run(project, sql)
    print(f"apply {path} -> {project}: HTTP {status}")
    if status >= 300:
        print(body[:1500])
        sys.exit(1)
