export function parseHash(hash = "") {
  const raw = (hash || "").replace(/^#/, "") || "/";
  const q = raw.indexOf("?");
  const pathPart = q === -1 ? raw : raw.slice(0, q);
  const query = q === -1 ? "" : raw.slice(q + 1);
  const params = new URLSearchParams(query);
  let path = pathPart.startsWith("/") ? pathPart : `/${pathPart}`;
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  const itemId = path.startsWith("/item/") ? decodeURIComponent(path.slice("/item/".length)) : "";
  return { path: itemId ? `/item/${itemId}` : path, params, itemId };
}

export function buildHash(path, params) {
  const search = params instanceof URLSearchParams ? params.toString() : new URLSearchParams(params || {}).toString();
  return `#${path}${search ? `?${search}` : ""}`;
}
