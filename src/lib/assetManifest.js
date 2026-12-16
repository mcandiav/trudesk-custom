'use strict'

const fs = require('fs')
const path = require('path')

const MANIFEST_PATH = path.join(__dirname, '../../public/js/asset-manifest.json')

let cachedManifest = null
let cachedMtime = 0

function loadManifest () {
  try {
    const stat = fs.statSync(MANIFEST_PATH)
    if (cachedManifest && stat.mtimeMs === cachedMtime) return cachedManifest
    cachedManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    cachedMtime = stat.mtimeMs
    return cachedManifest
  } catch (e) {
    return {}
  }
}

function resolveAsset (name) {
  const safeName = String(name || '')
    .replace(/^\/+/, '')
    .replace(/^js\//, '')
  const mapped = loadManifest()[safeName]
  return '/js/' + (mapped || safeName)
}

module.exports.resolveAsset = resolveAsset
