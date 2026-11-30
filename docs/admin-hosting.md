# TMT OFFICIAL host separation

## Production hostnames

- Public esports website: https://ff.tmtofficial.in
- Staff administration: https://admin.tmtofficial.in
- Main public website: https://tmtofficial.in

## Enforcement in application middleware

- Requests to `/admin` and `/admin/*` on `tmtofficial.in`, `www.tmtofficial.in` and `ff.tmtofficial.in` receive HTTP 403.
- `admin.tmtofficial.in` serves the admin route tree and the authentication/recovery/setup endpoints required to operate it. Other application paths return HTTP 404.
- The admin root redirects to `/admin`.
- The admin route still checks the database-backed session and role in server components/actions. Middleware cookie-presence checks are only an early gate, never the authorization decision.
- Session cookies must remain host-only. Do not set a `Domain` attribute or share a cookie between the public and admin hosts.
- Admin navigation links back to the main public site use the explicit `https://tmtofficial.in` origin.

## Deployment prerequisites

Cloudflare DNS and custom-domain routing are intentionally not changed by this repository commit. Before launch, attach the correct Worker/Pages deployment to both `ff.tmtofficial.in` and `admin.tmtofficial.in`, then test both hosts over HTTPS.

## Verification checklist

```sh
curl -i https://ff.tmtofficial.in/admin
# Expected: HTTP 403

curl -i https://tmtofficial.in/admin
# Expected: HTTP 403

curl -i https://admin.tmtofficial.in/
# Expected: redirect to /admin

curl -i https://admin.tmtofficial.in/admin
# Expected: redirect to /login?next=/admin when no session exists

curl -i https://admin.tmtofficial.in/dashboard
# Expected: HTTP 404
```

After login, verify that a player account is denied by the server-side role guard and staff accounts see only the sections granted by RBAC.
