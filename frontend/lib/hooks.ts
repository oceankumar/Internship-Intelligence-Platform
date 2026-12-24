"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

const cache = new Map<string, Promise<unknown>>();

/** Fetch-once GET for data that is the same on every page. */
export function useApi<T>(path: string | null): { data: T | null; error: string } {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string }>({ path: null, data: null, error: "" });
  useEffect(() => {
    if (!path) return;
    let live = true;
    if (!cache.has(path)) cache.set(path, api<T>(path).catch((e) => { cache.delete(path); throw e; }));
    (cache.get(path) as Promise<T>).then((data) => live && setState({ path, data, error: "" }), (e: Error) => live && setState({ path, data: null, error: e.message }));
    return () => { live = false; };
  }, [path]);
  return state.path === path ? state : { data: null, error: "" };
}
