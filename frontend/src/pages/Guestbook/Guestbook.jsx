import { memo, useEffect, useState } from "react";
import { m } from "framer-motion";
import { usePageSEO } from "../../utils/seo";
import { useAchievements } from "../../context/AchievementContext";
import { formatRelativeTime } from "../../utils/githubApi";
import PageHeader from "../../components/PageHeader/PageHeader";
import { containerVariants } from "../../utils/motionVariants";
const LOCAL_KEY = "portfolio_guestbook_local";
const TOKEN_KEY = "portfolio_guestbook_token";
const OWNED_KEY = "portfolio_guestbook_owned";
const BLOCKED_RE = /\b(?:spam|badword)\b/i;

function makeFallbackToken() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getOwnerToken() {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = makeFallbackToken();
      localStorage.setItem(TOKEN_KEY, token);
    }
    return token;
  } catch {
    return makeFallbackToken();
  }
}

function loadOwnedIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(OWNED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function rememberOwnedId(id) {
  try {
    const owned = loadOwnedIds();
    owned.add(id);
    localStorage.setItem(OWNED_KEY, JSON.stringify([...owned]));
  } catch {
    /* ignore */
  }
}

function forgetOwnedId(id) {
  try {
    const owned = loadOwnedIds();
    owned.delete(id);
    localStorage.setItem(OWNED_KEY, JSON.stringify([...owned]));
  } catch {
    /* ignore */
  }
}

function loadLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveLocal(entries) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(entries.slice(0, 40)));
  } catch {
    /* ignore */
  }
}

async function fetchGuestbook() {
  try {
    const res = await fetch("/api/guestbook");
    if (res.ok) {
      return { entries: await res.json(), localMode: false };
    }
    if (res.status === 503) {
      return { entries: loadLocal(), localMode: true };
    }
  } catch {
    /* fall through */
  }
  return { entries: loadLocal(), localMode: true };
}

async function postGuestbook(entry) {
  const ownerToken = getOwnerToken();
  try {
    const res = await fetch("/api/guestbook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...entry, ownerToken }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.entry?.id) rememberOwnedId(data.entry.id);
      return { entries: data.entries || [data.entry], localMode: false };
    }
    if (res.status === 503) throw new Error("offline");
    throw new Error(data.error || "Could not save to wall");
  } catch (error) {
    if (error.message === "offline" || error.message === "Failed to fetch") {
      const localEntry = { ...entry, id: `${Date.now()}-local`, owner_token: ownerToken };
      const local = [localEntry, ...loadLocal()];
      saveLocal(local);
      rememberOwnedId(localEntry.id);
      return { entries: local.map(({ owner_token: _owner_token, ...rest }) => rest), localMode: true };
    }
    throw error;
  }
}

async function removeGuestbookEntry(id) {
  const ownerToken = getOwnerToken();
  try {
    const res = await fetch("/api/guestbook", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ownerToken }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      forgetOwnedId(id);
      return { entries: data.entries || [], localMode: false };
    }
    if (res.status === 503) throw new Error("offline");
    throw new Error(data.error || "Could not remove stamp");
  } catch (error) {
    if (error.message === "offline" || error.message === "Failed to fetch") {
      const owned = loadOwnedIds();
      if (!owned.has(id)) throw new Error("You can only remove your own stamp.");
      const local = loadLocal().filter((entry) => entry.id !== id);
      saveLocal(local);
      forgetOwnedId(id);
      return {
        entries: local.map(({ owner_token: _owner_token, ...rest }) => rest),
        localMode: true,
      };
    }
    throw error;
  }
}

const Guestbook = memo(function Guestbook() {
  usePageSEO();
  const { track } = useAchievements();
  const [entries, setEntries] = useState([]);
  const [ownedIds, setOwnedIds] = useState(() => loadOwnedIds());
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [localMode, setLocalMode] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchGuestbook().then(({ entries: data, localMode: offline }) => {
      if (cancelled) return;
      setEntries(data);
      setLocalMode(offline);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 40);
    const cleanMsg = message.trim().slice(0, 140);
    if (!cleanName || !cleanMsg) return;
    if (BLOCKED_RE.test(cleanMsg)) {
      setStatus("Message blocked.");
      return;
    }
    try {
      const entry = { name: cleanName, message: cleanMsg, created_at: new Date().toISOString() };
      const result = await postGuestbook(entry);
      const nextEntries = Array.isArray(result.entries) ? result.entries : [entry, ...entries];
      setEntries(nextEntries);
      setOwnedIds(loadOwnedIds());
      setLocalMode(Boolean(result.localMode));
      setName("");
      setMessage("");
      setStatus(result.localMode ? "Stamped locally (dev/offline mode)." : "Stamped on the wall!");
      track("guestbook");
    } catch (error) {
      setStatus(error.message || "Could not post - try again later.");
    }
  };

  const removeEntry = async (id) => {
    if (removingId) return;
    setRemovingId(id);
    setStatus("");
    try {
      const result = await removeGuestbookEntry(id);
      setEntries(result.entries);
      setOwnedIds(loadOwnedIds());
      setLocalMode(Boolean(result.localMode));
      setStatus("Your stamp was removed.");
    } catch (error) {
      setStatus(error.message || "Could not remove stamp.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <m.section className="flex flex-col gap-10" initial="hidden" animate="visible" variants={containerVariants}>
      <PageHeader title="Guestbook" description="Sign the wall. Leave a stamp. No coffee allowed." />

      <form onSubmit={submit} className="border-4 border-outline bg-surface p-5 shadow-[6px_6px_0_var(--shadow-color)] grid gap-3 max-w-xl">
        <label htmlFor="guestbook-name" className="sr-only">Your name</label>
        <input
          id="guestbook-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          className="border-2 border-outline px-3 py-2 bg-surface-variant"
          maxLength={40}
        />
        <label htmlFor="guestbook-message" className="sr-only">Guestbook message</label>
        <textarea
          id="guestbook-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Message (140 chars)"
          className="border-2 border-outline px-3 py-2 bg-surface-variant min-h-[80px]"
          maxLength={140}
        />
        <button type="submit" className="border-4 border-outline px-4 py-3 font-label-bold  bg-primary-container text-on-primary-container shadow-[4px_4px_0_var(--shadow-color)] w-fit">
          Stamp It
        </button>
        {status && <p className="font-body-md text-sm">{status}</p>}
        {localMode && (
          <p className="font-body-md text-xs text-text-muted">
            Dev/offline mode - entries stay in this browser until Redis is reachable.
          </p>
        )}
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 content-visibility-auto">
        {entries.length === 0 && (
          <p className="font-body-md text-sm text-text-muted col-span-full border-4 border-dashed border-outline-variant p-8 text-center bg-surface-variant">
            No stamps yet. Be the first to sign the wall.
          </p>
        )}
        {entries.map((entry) => {
          const canRemove = ownedIds.has(entry.id);
          return (
            <article
              key={entry.id || entry.created_at}
              className="flex flex-col border-4 border-outline bg-surface shadow-[4px_4px_0_var(--shadow-color)] overflow-hidden min-h-[140px]"
            >
              <div className="border-b-4 border-outline bg-surface-variant px-4 py-3">
                <p className="font-label-bold  text-sm truncate">{entry.name}</p>
                {entry.created_at && (
                  <p className="font-mono text-[10px]  text-text-muted mt-0.5">
                    {formatRelativeTime(entry.created_at)}
                  </p>
                )}
              </div>
              <p className="font-body-md text-sm leading-relaxed px-4 py-4 flex-1">{entry.message}</p>
              {canRemove && (
                <div className="px-4 pb-4 pt-0">
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    disabled={removingId === entry.id}
                    className="font-mono text-[10px]  tracking-wider text-text-muted hover:text-on-surface underline underline-offset-2 disabled:opacity-50"
                    aria-label={`Remove your stamp from ${entry.name}`}
                  >
                    {removingId === entry.id ? "Removing…" : "Remove my stamp"}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </m.section>
  );
});

export default Guestbook;
