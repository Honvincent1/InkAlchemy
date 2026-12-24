export async function readApiJson<T = Record<string, unknown>>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const raw = await res.text();
  let parsed: unknown = null;

  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error(
            "API endpoint not found (404). Make sure the backend API is deployed and running."
          );
        }
        if (res.status === 502 || res.status === 504) {
          throw new Error(
            "The server took too long to respond. Please try again with shorter text."
          );
        }
        throw new Error(raw.replace(/<[^>]*>/g, " ").trim().slice(0, 180) || fallbackError);
      }
      throw new Error("The server returned an unexpected response. Please try again.");
    }
  }

  if (!res.ok) {
    const serverError =
      parsed &&
      typeof parsed === "object" &&
      "error" in parsed &&
      typeof (parsed as { error?: unknown }).error === "string"
        ? (parsed as { error: string }).error
        : fallbackError;
    throw new Error(serverError);
  }

  return (parsed ?? {}) as T;
}
