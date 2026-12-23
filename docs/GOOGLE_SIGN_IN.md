# Google sign-in

Use the [Google Identity Services setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) to create a Web application OAuth client. Configure branding and test users as needed. Register the exact development origin, including port, under Authorized JavaScript origins. For local development add http://localhost and http://localhost:5173 and, if using the numeric loopback URL, http://127.0.0.1:5173. Use HTTPS in production.

In backend/.env set GOOGLE_CLIENT_ID to the public web client ID ending in .apps.googleusercontent.com. Never put an OAuth secret in frontend code. This popup flow does not need a client secret or a redirect endpoint. Set a stable SECRET_KEY for Flask and keep it private.

From backend with the virtual environment active and PostgreSQL configured:

    python -m pip install -r requirements.txt
    python -m flask --app app install-google

Restart Flask. The isolated local demo launcher runs the migration automatically. With no client ID configured the normal password forms remain available and the Google button is hidden.

Check /login and /register. First-time members must confirm their candidate or employer profile. Existing password users must confirm their password to link Google. Subsequent sign-ins use the verified Google subject. The role is always read from Talentra. Google sign-in does not grant access to Gmail or Drive.
