"""Local read-only Przepisnik panel with admin-only backup imports."""

from asyncio import Lock
from pathlib import Path
import time
import uuid

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import (
    DOMAIN, VERSION, PANEL_TITLE, PANEL_ICON, PANEL_ELEMENT, PANEL_SCRIPT,
    STORAGE_KEY, MAX_UPLOAD_BYTES, MAX_CHUNK_BYTES, UPLOAD_TIMEOUT,
)
from .recipes import normalize_backup, summarize


class RecipeLibrary:
    """Persistent recipe collection and pending imports."""

    def __init__(self, hass):
        self.store = Store(hass, 1, STORAGE_KEY, private=True, atomic_writes=True)
        self.data = {}
        self.uploads = {}
        self.lock = Lock()

    def expire_uploads(self):
        now = time.monotonic()
        for key in list(self.uploads):
            if now - self.uploads[key]["last"] > UPLOAD_TIMEOUT:
                del self.uploads[key]

    def get_upload(self, connection, upload_id):
        self.expire_uploads()
        upload = self.uploads.get(upload_id)
        if upload is None or upload["user"] != connection.user.id:
            return None
        return upload


async def async_setup(hass: HomeAssistant, config):
    """Set up shared static asset and API commands."""
    script = Path(__file__).parent / "frontend" / "recipe-panel.js"
    await hass.http.async_register_static_paths([
        StaticPathConfig(PANEL_SCRIPT, str(script), False),
    ])
    for command in (ws_list, ws_detail, ws_import_start, ws_import_chunk, ws_import_finish, ws_import_cancel):
        websocket_api.async_register_command(hass, command)
    return True


async def async_setup_entry(hass: HomeAssistant, entry):
    """Load saved recipes and register the menu item."""
    library = RecipeLibrary(hass)
    library.data = await library.store.async_load() or {}
    hass.data[DOMAIN] = library
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=PANEL_ELEMENT,
        frontend_url_path=DOMAIN,
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        module_url=f"{PANEL_SCRIPT}?v={VERSION}",
        require_admin=False,
        config={},
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry):
    """Remove panel; keep saved recipes for reinstalls."""
    frontend.async_remove_panel(hass, DOMAIN)
    hass.data.pop(DOMAIN, None)
    return True


def _library(hass, connection, msg):
    library = hass.data.get(DOMAIN)
    if library is None:
        connection.send_error(msg["id"], "not_loaded", "Przepisnik nie jest załadowany.")
    return library


def _current_upload(hass, connection, msg):
    library = _library(hass, connection, msg)
    if library is None:
        return None, None
    upload = library.get_upload(connection, msg["upload_id"])
    if upload is None:
        connection.send_error(msg["id"], "invalid_upload", "Import wygasł lub jest niedostępny.")
    return library, upload


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/list"})
@callback
def ws_list(hass, connection, msg):
    library = _library(hass, connection, msg)
    if library is not None:
        connection.send_result(msg["id"], summarize(library.data))


@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/detail", vol.Required("recipe_id"): str,
})
@callback
def ws_detail(hass, connection, msg):
    library = _library(hass, connection, msg)
    if library is None:
        return
    for recipe in library.data.get("recipes", []):
        if recipe["id"] == msg["recipe_id"]:
            connection.send_result(msg["id"], recipe)
            return
    connection.send_error(msg["id"], "not_found", "Nie znaleziono przepisu.")


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/import_start"})
@callback
def ws_import_start(hass, connection, msg):
    library = _library(hass, connection, msg)
    if library is None:
        return
    library.expire_uploads()
    for key in list(library.uploads):
        if library.uploads[key]["user"] == connection.user.id:
            del library.uploads[key]
    if len(library.uploads) >= 4:
        connection.send_error(msg["id"], "busy", "Trwa za dużo importów. Spróbuj później.")
        return
    upload_id = uuid.uuid4().hex
    library.uploads[upload_id] = {
        "user": connection.user.id, "parts": [], "size": 0, "last": time.monotonic(),
    }
    connection.send_result(msg["id"], {"upload_id": upload_id})


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/import_chunk",
    vol.Required("upload_id"): str,
    vol.Required("chunk"): str,
})
@callback
def ws_import_chunk(hass, connection, msg):
    library, upload = _current_upload(hass, connection, msg)
    if upload is None:
        return
    try:
        size = len(msg["chunk"].encode("utf-8"))
    except UnicodeError:
        connection.send_error(msg["id"], "invalid_encoding", "Nieprawidłowe kodowanie tekstu.")
        return
    if not size or size > MAX_CHUNK_BYTES or upload["size"] + size > MAX_UPLOAD_BYTES:
        library.uploads.pop(msg["upload_id"], None)
        connection.send_error(msg["id"], "too_large", "Nieprawidłowy rozmiar danych importu.")
        return
    upload["parts"].append(msg["chunk"])
    upload["size"] += size
    upload["last"] = time.monotonic()
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/import_finish", vol.Required("upload_id"): str,
})
@websocket_api.async_response
async def ws_import_finish(hass, connection, msg):
    library, upload = _current_upload(hass, connection, msg)
    if upload is None:
        return
    library.uploads.pop(msg["upload_id"], None)
    try:
        data = await hass.async_add_executor_job(normalize_backup, "".join(upload["parts"]))
    except (ValueError, UnicodeError) as err:
        connection.send_error(msg["id"], "invalid_backup", str(err))
        return
    async with library.lock:
        try:
            await library.store.async_save(data)
        except Exception:
            connection.send_error(msg["id"], "save_failed", "Nie udało się zapisać kopii w HA.")
            return
        library.data = data
    connection.send_result(msg["id"], {"count": len(data["recipes"]), "imported_at": data["imported_at"]})


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): f"{DOMAIN}/import_cancel", vol.Required("upload_id"): str,
})
@callback
def ws_import_cancel(hass, connection, msg):
    library, upload = _current_upload(hass, connection, msg)
    if upload is not None:
        library.uploads.pop(msg["upload_id"], None)
        connection.send_result(msg["id"])
