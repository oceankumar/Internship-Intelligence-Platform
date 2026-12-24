"""Loads the published index, keeps it fresh in the background, and reads descriptions on demand."""

from __future__ import annotations

import asyncio
import logging
import time
import zlib
from collections import OrderedDict
from pathlib import Path

import httpx
import orjson

from .config import Settings
from .engine.embedder import get_embedder
from .engine.index import Index
from .engine.matcher import Matcher

log = logging.getLogger("store")


class Store:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.matcher: Matcher | None = None
        self.origin = "none"
        self.checked = 0.0
        self.lock = asyncio.Lock()
        self.task: asyncio.Task | None = None
        self.texts: OrderedDict[str, str] = OrderedDict()
        self.client = httpx.AsyncClient(timeout=httpx.Timeout(25, connect=6), follow_redirects=True, headers={"User-Agent": "InternAI-api/4.0"})

    async def ready(self) -> Matcher:
        if self.matcher is None:
            async with self.lock:
                if self.matcher is None:
                    await self._load_first()
        elif self.origin != "folder" and time.time() - self.checked > self.settings.refresh_seconds and (self.task is None or self.task.done()):
            self.checked = time.time()
            self.task = asyncio.create_task(self._refresh())
        assert self.matcher
        return self.matcher

    async def _load_first(self) -> None:
        if self.settings.index_dir:
            await self._from_folder(Path(self.settings.index_dir), "folder")
            return
        try:
            await self._from_release()
        except (httpx.HTTPError, ValueError, KeyError, OSError) as exc:
            log.warning("release index unavailable error=%s; using bundled seed", type(exc).__name__)
            await self._from_folder(Path(self.settings.seed_dir), "seed")
        self.checked = time.time()

    async def _refresh(self) -> None:
        try:
            await self._from_release()
        except Exception as exc:  # keep serving what is already loaded
            log.warning("refresh failed error=%s", type(exc).__name__)

    async def _from_release(self) -> None:
        base = self.settings.index_url.rstrip("/")
        manifest = orjson.loads((await self._get(f"{base}/manifest.json")).content)
        if self.matcher and self.origin == "release" and manifest["built_at"] == self.matcher.index.info["built_at"]:
            return
        core = (await self._get(f"{base}/{manifest['files']['core']}")).content
        index = await asyncio.to_thread(Index, core)
        self.matcher, self.origin = Matcher(index, get_embedder()), "release"
        self.texts.clear()

    async def _from_folder(self, folder: Path, origin: str) -> None:
        manifest = orjson.loads((folder / "manifest.json").read_bytes())
        index = await asyncio.to_thread(Index, (folder / manifest["files"]["core"]).read_bytes())
        self.folder = folder
        self.matcher, self.origin = Matcher(index, get_embedder()), origin

    async def _get(self, url: str, **headers: str) -> httpx.Response:
        response = await self.client.get(url, headers=headers)
        response.raise_for_status()
        return response

    async def text(self, job_id: str) -> str:
        """One description, fetched by byte range so the whole 50 MB file never has to load."""
        if job_id in self.texts:
            self.texts.move_to_end(job_id)
            return self.texts[job_id]
        matcher = await self.ready()
        index = matcher.index
        start, end = index.text_range(index.by_id[job_id])
        name = index.info["files"]["texts"]
        if self.origin == "release":
            response = await self._get(f"{self.settings.index_url.rstrip('/')}/{name}", Range=f"bytes={start}-{end - 1}")
            data = response.content if response.status_code == 206 else response.content[start:end]
        else:
            with open(self.folder / name, "rb") as file:
                file.seek(start)
                data = file.read(end - start)
        text = zlib.decompress(data).decode()
        self.texts[job_id] = text
        if len(self.texts) > 800:
            self.texts.popitem(last=False)
        return text
