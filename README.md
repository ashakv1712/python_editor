# Python Editor

A Python editor for the browser, with p5, turtle, a command library, assets and live sharing.

Run it on your computer: `npm install`, then `npm run dev`, then open http://localhost:3000

## Turn on Share and Live share
1. Supabase > SQL Editor: paste all of `supabase/setup.sql` and run it.
2. Google Cloud console > Google Auth Platform: create a *Web application* client.
   - Authorised JavaScript origin: your site's address
   - Authorised redirect URI: the callback URL shown in Supabase under Authentication > Providers > Google
   - Audience: External, and publish the app
3. Supabase > Authentication > Providers > Google: paste the Client ID and Client Secret, and turn it on.
4. Supabase > Authentication > URL Configuration: add `https://your-site/**` to Redirect URLs.
5. Vercel > Settings > Environment Variables: add the two names in `.env.example`, then redeploy.

Optional: `supabase/teachers-only.sql` limits who can start sessions and create links.

`player-src/p5.learn.js` is Strive's (Apache License 2.0). Keep its notice.
