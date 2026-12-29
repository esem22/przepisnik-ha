"""Constants for Przepisnik HA."""

DOMAIN = "przepisnik"
VERSION = "0.1.1"
PANEL_TITLE = "Przepisy"
PANEL_ICON = "mdi:book-open-variant"
PANEL_ELEMENT = "przepisnik-panel"
PANEL_SCRIPT = "/przepisnik_assets/recipe-panel.js"
STORAGE_KEY = "przepisnik.recipes"
MAX_UPLOAD_BYTES = 40 * 1024 * 1024
MAX_CHUNK_BYTES = 256 * 1024
UPLOAD_TIMEOUT = 600
GITHUB_DOWNLOAD_TIMEOUT = 60
