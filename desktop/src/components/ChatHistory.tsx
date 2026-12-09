import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Ellipsis, Pencil, Pin, PinOff, Search, SquarePen, Trash2, X } from "lucide-react";

export type ChatHistoryTheme = "auto" | "light" | "dark";

/** The palette as CSS variables, so the list follows the theme. Written out in full so Tailwind sees every class. */
const THEME: Record<ChatHistoryTheme, string> = {
  light: "[--ch-bg:#f9f9fb] [--ch-on:#ebebef] [--ch-hover:#f0f0f3] [--ch-text:#1d1d1f] [--ch-sub:#6e6e73] [--ch-menu:#ffffff] [--ch-bad:#d70015] [--ch-mark:#ffe58a] [--ch-ink:#1d1d1f] [--ch-inkon:#ffffff] [--ch-edge:0_0_0_1px_rgba(0,0,0,.06)] [--ch-pop:0_0_0_1px_rgba(0,0,0,.07),0_18px_40px_-16px_rgba(0,0,0,.3)]",
  dark: "[--ch-bg:#1c1c1e] [--ch-on:#303033] [--ch-hover:#28282a] [--ch-text:#f5f5f7] [--ch-sub:#a1a1a6] [--ch-menu:#2c2c2e] [--ch-bad:#ff6961] [--ch-mark:#6b5610] [--ch-ink:#f5f5f7] [--ch-inkon:#1d1d1f] [--ch-edge:0_0_0_1px_rgba(255,255,255,.09)] [--ch-pop:0_0_0_1px_rgba(255,255,255,.13),0_18px_40px_-16px_rgba(0,0,0,.9)]",
  auto: "[--ch-bg:#f9f9fb] [--ch-on:#ebebef] [--ch-hover:#f0f0f3] [--ch-text:#1d1d1f] [--ch-sub:#6e6e73] [--ch-menu:#ffffff] [--ch-bad:#d70015] [--ch-mark:#ffe58a] [--ch-ink:#1d1d1f] [--ch-inkon:#ffffff] [--ch-edge:0_0_0_1px_rgba(0,0,0,.06)] [--ch-pop:0_0_0_1px_rgba(0,0,0,.07),0_18px_40px_-16px_rgba(0,0,0,.3)] dark:[--ch-bg:#1c1c1e] dark:[--ch-on:#303033] dark:[--ch-hover:#28282a] dark:[--ch-text:#f5f5f7] dark:[--ch-sub:#a1a1a6] dark:[--ch-menu:#2c2c2e] dark:[--ch-bad:#ff6961] dark:[--ch-mark:#6b5610] dark:[--ch-ink:#f5f5f7] dark:[--ch-inkon:#1d1d1f] dark:[--ch-edge:0_0_0_1px_rgba(255,255,255,.09)] dark:[--ch-pop:0_0_0_1px_rgba(255,255,255,.13),0_18px_40px_-16px_rgba(0,0,0,.9)]",
};

export type ChatHistoryItem = { id: string; title: string; /** Days since it was last used: 0 is today. */ daysAgo: number; pinned?: boolean };
export interface ChatHistoryProps {
  /** Newest first. The list keeps its own copy, so pinning, renaming and deleting show at once. */
  chats?: ChatHistoryItem[];
  /** The one that is open. */
  activeId?: string;
  onOpen?: (chat: ChatHistoryItem) => void;
  onNew?: () => void;
  onPin?: (chat: ChatHistoryItem, pinned: boolean) => void;
  onRename?: (chat: ChatHistoryItem, title: string) => void;
  /** Called once the chance to undo has passed. */
  onDelete?: (chat: ChatHistoryItem) => void;
  /** Height in px. */
  height?: number;
  theme?: ChatHistoryTheme;
  /** Pins and opens chats by itself until someone touches it. */
  autoplay?: boolean;
  className?: string;
}

const CHATS: ChatHistoryItem[] = [
  { id: "a", title: "Lisbon in three days", daysAgo: 0, pinned: true },
  { id: "b", title: "Why is the build slow?", daysAgo: 0 },
  { id: "c", title: "Reply to the landlord", daysAgo: 0 },
  { id: "d", title: "Names for a bakery", daysAgo: 1 },
  { id: "e", title: "Explain index funds simply", daysAgo: 1 },
  { id: "f", title: "Half marathon plan", daysAgo: 3 },
  { id: "g", title: "Interview questions for a designer", daysAgo: 5 },
  { id: "h", title: "Sourdough that won't rise", daysAgo: 12 },
];

const SPRING = { type: "spring" as const, stiffness: 480, damping: 42 };
const UNDO_FOR = 5000;
const GROUPS: { name: string; holds: (c: ChatHistoryItem) => boolean }[] = [
  { name: "Pinned", holds: (c) => !!c.pinned },
  { name: "Today", holds: (c) => c.daysAgo < 1 },
  { name: "Yesterday", holds: (c) => c.daysAgo < 2 },
  { name: "This week", holds: (c) => c.daysAgo < 7 },
  { name: "Earlier", holds: () => true },
];

/**
 * The list of chats down the side of an assistant, with nothing on it you don't need yet. Titles only, under the days they are
 * from. Point at one for its menu: pin it and it travels up to the top, rename it where it stands, delete it and there are a few
 * seconds to change your mind. Search filters as you type and marks what matched. The arrow keys walk the list, F2 renames and
 * Delete deletes.
 */
export function ChatHistory({ chats: given = CHATS, activeId, onOpen, onNew, onPin, onRename, onDelete, height = 460, theme = "auto", autoplay = false, className = "" }: ChatHistoryProps) {
  const still = !!useReducedMotion();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const visible = useInView(root, { amount: 0.4 });
  const [prevGiven, setPrevGiven] = useState(given);
  const [chats, setChats] = useState(given);
  if (given !== prevGiven) {
    setPrevGiven(given);
    setChats(given);
  }
  const [own, setOwn] = useState(activeId ?? given[1]?.id ?? given[0]?.id);
  const active = activeId ?? own;
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  /** Near the foot of the list the menu opens upwards, or it would be cut off. */
  const [up, setUp] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [gone, setGone] = useState<{ chat: ChatHistoryItem; at: number } | null>(null);
  const [touched, setTouched] = useState(false);
  const demo = autoplay && !touched && visible && !still;

  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const left = new Set(chats.filter((c) => c.id !== gone?.chat.id && (!needle || c.title.toLowerCase().includes(needle))));
    return GROUPS.map((g) => {
      const items = [...left].filter(g.holds);
      items.forEach((c) => left.delete(c));
      return { name: g.name, items };
    }).filter((g) => g.items.length);
  }, [chats, needle, gone]);

  const open = (c: ChatHistoryItem) => {
    setOwn(c.id);
    onOpen?.(c);
  };
  const pin = (c: ChatHistoryItem, tell = true) => {
    setChats((l) => l.map((x) => (x.id === c.id ? { ...x, pinned: !c.pinned } : x)));
    setMenu(null);
    if (tell) onPin?.(c, !c.pinned);
  };
  const rename = (c: ChatHistoryItem, title: string | null) => {
    setRenaming(null);
    const to = title?.trim();
    if (to && to !== c.title) {
      setChats((l) => l.map((x) => (x.id === c.id ? { ...x, title: to } : x)));
      onRename?.(c, to);
    }
    requestAnimationFrame(() => row(c.id)?.focus({ preventScroll: true }));
  };
  const row = (chat: string) => root.current?.querySelector<HTMLElement>(`[data-chat="${chat}"]`);
  const rows = () => [...(root.current?.querySelectorAll<HTMLElement>("[data-chat]") ?? [])];

  const told = useRef(onDelete);
  useEffect(() => {
    told.current = onDelete;
  });
  const settle = (g: { chat: ChatHistoryItem } | null) => {
    if (!g) return;
    setChats((l) => l.filter((x) => x.id !== g.chat.id));
    told.current?.(g.chat);
  };
  const remove = (c: ChatHistoryItem) => {
    const list = rows();
    const at = list.findIndex((r) => r.dataset.chat === c.id);
    const next = list[at + 1] ?? list[at - 1];
    settle(gone); // the one before can't be undone any more
    setMenu(null);
    setGone({ chat: c, at: (gone?.at ?? 0) + 1 });
    requestAnimationFrame(() => next?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    if (!gone) return;
    const t = setTimeout(() => {
      setChats((l) => l.filter((x) => x.id !== gone.chat.id));
      told.current?.(gone.chat);
      setGone(null);
    }, UNDO_FOR);
    return () => clearTimeout(t);
  }, [gone]);

  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !(e.target as Element).closest?.("[data-menu]") && setMenu(null);
    window.addEventListener("pointerdown", away);
    return () => window.removeEventListener("pointerdown", away);
  }, [menu]);

  const walk = (e: KeyboardEvent, c: ChatHistoryItem) => {
    const list = rows();
    const at = list.findIndex((r) => r.dataset.chat === c.id);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      list[Math.max(0, Math.min(list.length - 1, to))]?.focus();
    } else if (e.key === "F2") {
      e.preventDefault();
      setRenaming(c.id);
    } else if (e.key === "Delete" || (e.key === "Backspace" && e.metaKey)) {
      e.preventDefault();
      remove(c);
    }
  };

  // ---- the demo: pin one, unpin it, open another ----
  const act = useRef({ pin, chats });
  useEffect(() => {
    act.current = { pin, chats };
  });
  useEffect(() => {
    if (!demo) return;
    let alive = true;
    let turn = 0;
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    (async () => {
      await wait(1200);
      while (alive) {
        const list = act.current.chats;
        const c = list[3 + (turn++ % 3)] ?? list[0];
        if (!c) return;
        setOwn(c.id);
        await wait(900);
        if (!alive) return;
        act.current.pin(c, false);
        await wait(2200);
        if (!alive) return;
        act.current.pin({ ...c, pinned: !c.pinned }, false);
        await wait(1500);
      }
    })();
    return () => {
      alive = false;
    };
  }, [demo]);

  const quick = still ? { duration: 0 } : SPRING;
  const focus = "outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0071e3]";
  const first = groups[0]?.items[0]?.id;
  const tabbable = groups.some((g) => g.items.some((c) => c.id === active)) ? active : first;
  return (
    <div
      ref={root}
      onPointerDownCapture={() => setTouched(true)}
      onFocusCapture={(e) => e.target.matches(":focus-visible") && setTouched(true)}
      className={`relative flex w-full max-w-[280px] flex-col overflow-hidden rounded-[22px] bg-[var(--ch-bg)] text-left text-[14.5px] leading-5 tracking-[-0.01em] text-[var(--ch-text)] [box-shadow:var(--ch-edge)] ${THEME[theme]} ${className}`}
      style={{ height }}
    >
      <div className="flex shrink-0 items-center gap-1 p-2">
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-[12px] px-3 transition-colors focus-within:bg-[var(--ch-hover)] hover:bg-[var(--ch-hover)]">
          <Search aria-hidden className="size-4 shrink-0 text-[var(--ch-sub)]" strokeWidth={1.9} />
          <span className="sr-only">Search chats</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
              if (e.key === "ArrowDown") {
                e.preventDefault();
                rows()[0]?.focus();
              }
            }}
            placeholder="Search"
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[var(--ch-sub)] sm:text-[14.5px]"
          />
          {query ? (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className={`-mr-1.5 grid size-6 place-items-center rounded-full text-[var(--ch-sub)] ${focus}`}>
              <X className="size-3.5" strokeWidth={2.2} />
            </button>
          ) : null}
        </label>
        <button type="button" aria-label="New chat" onClick={() => onNew?.()} className={`grid size-9 shrink-0 place-items-center rounded-[12px] text-[var(--ch-sub)] transition-colors hover:bg-[var(--ch-hover)] hover:text-[var(--ch-text)] ${focus}`}>
          <SquarePen className="size-[17px]" strokeWidth={1.9} />
        </button>
      </div>

      <motion.nav aria-label="Chats" layoutScroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4 [mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {groups.length ? null : <p className="px-3 py-2 text-[var(--ch-sub)]">No chats with “{query.trim()}”</p>}
        {groups.map((g) => (
          <div key={g.name} role="group" aria-labelledby={`${id}-${g.name}`}>
            <motion.h3 layout={still ? false : "position"} transition={quick} id={`${id}-${g.name}`} className="px-3 pb-1 pt-3 text-[12.5px] leading-4 text-[var(--ch-sub)]">
              {g.name}
            </motion.h3>
            <ul>
              {g.items.map((c) => {
                const on = c.id === active;
                return (
                  <motion.li key={c.id} layout={still ? false : "position"} layoutId={still ? undefined : `${id}-${c.id}`} transition={quick} className={`group relative ${menu === c.id ? "z-20" : ""}`}>
                    {renaming === c.id ? (
                      <Rename title={c.title} onDone={(t) => rename(c, t)} />
                    ) : (
                      <>
                        <button
                          type="button"
                          data-chat={c.id}
                          tabIndex={c.id === tabbable ? 0 : -1}
                          aria-current={on ? "page" : undefined}
                          onClick={() => open(c)}
                          onDoubleClick={() => setRenaming(c.id)}
                          onKeyDown={(e) => walk(e, c)}
                          className={`flex h-9 w-full items-center rounded-[12px] pl-3 pr-3 text-left transition-colors group-hover:pr-10 ${on ? "bg-[var(--ch-on)]" : "hover:bg-[var(--ch-hover)] group-hover:bg-[var(--ch-hover)]"} ${menu === c.id ? "pr-10" : ""} [@media(hover:none)]:pr-10 ${focus}`}
                        >
                          <span className="truncate">
                            <Marked text={c.title} needle={needle} />
                          </span>
                        </button>
                        <button
                          type="button"
                          data-menu
                          aria-label={`More for ${c.title}`}
                          aria-haspopup="menu"
                          aria-expanded={menu === c.id}
                          onClick={(e) => {
                            const list = e.currentTarget.closest("nav")?.getBoundingClientRect();
                            setUp(!!list && list.bottom - e.currentTarget.getBoundingClientRect().bottom < 140);
                            setMenu(menu === c.id ? null : c.id);
                            if (e.detail === 0) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus());
                          }}
                          className={`absolute right-1 top-1 grid size-7 place-items-center rounded-full text-[var(--ch-sub)] opacity-0 transition-opacity hover:text-[var(--ch-text)] focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 [@media(hover:none)]:opacity-100 ${focus}`}
                        >
                          <Ellipsis className="size-4" strokeWidth={2} />
                        </button>
                        <AnimatePresence>
                          {menu === c.id ? (
                            <Menu still={still} up={up} onClose={() => (setMenu(null), row(c.id)?.focus({ preventScroll: true }))}>
                              <Item icon={c.pinned ? <PinOff /> : <Pin />} onPick={() => pin(c)}>
                                {c.pinned ? "Unpin" : "Pin"}
                              </Item>
                              <Item icon={<Pencil />} onPick={() => (setMenu(null), setRenaming(c.id))}>
                                Rename
                              </Item>
                              <Item icon={<Trash2 />} bad onPick={() => remove(c)}>
                                Delete
                              </Item>
                            </Menu>
                          ) : null}
                        </AnimatePresence>
                      </>
                    )}
                  </motion.li>
                );
              })}
            </ul>
          </div>
        ))}
      </motion.nav>

      <AnimatePresence>
        {gone ? (
          <motion.div
            key={gone.at}
            role="status"
            className="absolute inset-x-2 bottom-2 z-30 flex h-11 items-center gap-2 rounded-[14px] bg-[var(--ch-ink)] pl-3.5 pr-1.5 text-[14px] text-[var(--ch-inkon)]"
            initial={still ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: still ? 0 : 10, transition: { duration: still ? 0 : 0.14 } }}
            transition={quick}
          >
            <span className="min-w-0 flex-1 truncate">Deleted {gone.chat.title}</span>
            <button type="button" onClick={() => setGone(null)} className="h-8 shrink-0 rounded-full px-3 font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-current">
              Undo
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** The title with what was searched for marked. */
function Marked({ text, needle }: { text: string; needle: string }) {
  const at = needle ? text.toLowerCase().indexOf(needle) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-[3px] bg-[var(--ch-mark)] text-inherit">{text.slice(at, at + needle.length)}</mark>
      {text.slice(at + needle.length)}
    </>
  );
}

function Rename({ title, onDone }: { title: string; onDone: (title: string | null) => void }) {
  const [value, setValue] = useState(title);
  const done = useRef(false);
  const end = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <input
      autoFocus
      aria-label={`Rename ${title}`}
      value={value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => end(value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") end(value);
        if (e.key === "Escape") end(null);
      }}
      className="block h-9 w-full rounded-[12px] bg-[var(--ch-menu)] px-3 text-[16px] outline-none [box-shadow:0_0_0_2px_#0071e3_inset] sm:text-[14.5px]"
    />
  );
}

function Menu({ still, up, onClose, children }: { still: boolean; up: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <motion.div
      ref={box}
      data-menu
      role="menu"
      className={`absolute right-1 w-[150px] rounded-[16px] bg-[var(--ch-menu)] p-1.5 [box-shadow:var(--ch-pop)] ${up ? "bottom-9" : "top-9"}`}
      style={{ transformOrigin: up ? "calc(100% - 14px) 100%" : "calc(100% - 14px) 0" }}
      onKeyDown={(e) => {
        const items = [...(box.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
        const at = items.indexOf(document.activeElement as HTMLElement);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
        }
        if (e.key === "Escape" || e.key === "Tab") onClose();
      }}
      initial={still ? false : { opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: still ? 0 : 0.1 } }}
      transition={still ? { duration: 0 } : { type: "spring", stiffness: 560, damping: 36 }}
    >
      {children}
    </motion.div>
  );
}

function Item({ icon, bad = false, onPick, children }: { icon: ReactNode; bad?: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button type="button" role="menuitem" onClick={onPick} className={`flex h-9 w-full items-center gap-2.5 rounded-[11px] px-2.5 text-left outline-none hover:bg-[var(--ch-hover)] focus-visible:bg-[var(--ch-hover)] [&_svg]:size-4 [&_svg]:stroke-[1.9] ${bad ? "text-[var(--ch-bad)]" : ""}`}>
      {icon}
      {children}
    </button>
  );
}
