# IG Food Map — MVP v2

Interactive map for saving Instagram food reviews with geotagging, filters, oEmbed preview, Mapbox Places search, CSV import, and local persistence.

## Features
- Add places with Instagram links, rating, cuisine, tags, notes
- Mapbox Places search (auto geocoding) — requires `VITE_MAPBOX_TOKEN`
- Instagram post preview in popups (oEmbed)
- Filter by cuisine, price, rating, and tags; free text search
- CSV import (`title,igUrl,lat,lng,cuisine,price,rating,tags,notes`)
- Import/Export JSON, favorites, localStorage persistence

## Local Dev
```bash
npm install
cp .env.example .env   # then set VITE_MAPBOX_TOKEN
npm run dev
```

## Deploy to Vercel
1. **Create project**: vercel.com → Add New… → Project → Upload → select the **project folder** (not the zip).
2. **Framework preset**: Vite (auto).
3. **Build settings**:
   - Install: `npm install`
   - Build: `npm run build`
   - Output: `dist`
4. **Environment variable** (for Places search):
   - In Vercel → Project → Settings → Environment Variables → Add:
     - `VITE_MAPBOX_TOKEN` = *your Mapbox token*
   - Redeploy to apply env vars.
5. **Instagram embeds** work out of the box via `<script src="https://www.instagram.com/embed.js">` in `index.html`.
6. Done — get the live URL.

## Getting a Mapbox token
- Create a free Mapbox account → Account → Access Tokens → copy the **Default public token**.
- Paste it into `.env` locally and/or Vercel env as `VITE_MAPBOX_TOKEN`.

## CSV format
```
title,igUrl,lat,lng,cuisine,price,rating,tags,notes
"Restoran ABC","https://www.instagram.com/p/xxxx","3.1234","101.5678","Malaysian","$$","4.5","nasi lemak,spicy","Great sambal"
```
