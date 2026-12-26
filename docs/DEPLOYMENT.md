# Deployment

**Status: not deployed yet.** The Docker image was built and tested on a local machine. Follow
these steps to put it online. The same container serves the API and the frontend.

## Free option: Neon (database) and Render (application)

1. Push the repository to GitHub.
2. Create a free PostgreSQL project at https://neon.tech and copy the connection string.
3. On https://render.com choose **New > Web Service**, select the repository and the **Docker** runtime.
4. Set the health check path to `/api/health/ready` and add these environment variables:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | the Neon connection string |
   | `JWT_SECRET` | output of `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `DEMO_PASSWORD` | a password for the demo accounts |
   | `FORWARDED_ALLOW_IPS` | `*` (Render's proxy tells the app the real client address) |

5. Migrations run every time the container starts. Load the demo data from your own computer
   (inside `backend/`, with the same environment variables):

   ```bash
   python -m app.cli seed
   ```

6. Create your own administrator:

   ```bash
   python -m app.cli create-admin --email you@example.com --name "Your Name"
   ```

Check the current limits of the free plans before you start: free services usually sleep when
nobody uses them, and the first request after that is slow.

## Check the deployment

```bash
curl https://YOUR-APP.onrender.com/api/health/ready
```

Expected: `{"status":"ok","database":"ok","cache":"memory"}`. Then sign in with a demo account,
sign in, open Learning plan and see the stops on the line.
