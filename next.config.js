const path = require('path')
const fs = require('fs')

// Numéro de version de chaque mise en ligne (23/12) : publié dans
// /version.json et gravé dans l'app. Les téléphones des formés et la TV le
// comparent régulièrement et se rechargent seuls quand une nouvelle version
// est en ligne (une page ouverte gardait l'ancienne version, cf. MiseAJourAuto).
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now()}`
try { fs.writeFileSync(path.join(__dirname, 'public', 'version.json'), JSON.stringify({ version: VERSION })) } catch {}

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_VERSION: VERSION },
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // Évite que Next prenne un mauvais dossier racine (/Users/…) et ignore .env.local
  outputFileTracingRoot: path.join(__dirname),
  turbopack: {
    root: __dirname,
  },
}

module.exports = nextConfig
