import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
    Sun,
    Users,
    Layers,
    Inbox,
    Clock3,
    CheckCheck,
    Plus,
    ChevronDown,
    ChevronRight,
    Search,
    Star,
    CalendarDays,
    ListChecks,
    Folder,
    ArrowUpRight,
    X,
    HardDrive,
    PanelRight,
    Check,
    Archive,
    Grid2X2,
} from "lucide-react";
import type { Task } from "../../../../packages/core/src/types";
import { derive } from "./logic";
import { seed } from "./seed";
import "./style.css";

type Data = ReturnType<typeof seed>;
const w = window as any;
const iso = (d: Date) =>
    [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
    ].join("-");
const team = (t: Task) => t.tags.some((x) => ["跟进", "#跟进"].includes(x));
const icon = (I: any, color?: string) => (
    <I size={17} color={color} strokeWidth={1.8} />
);
const names: Record<string, string> = {
    next: "下一步",
    inbox: "收集箱",
    waiting: "等待中",
    someday: "将来 / 也许",
    done: "已完成",
};
const initial: Data = w.__Z_DATA__ ?? seed(new Date());
function App() {
    const [create, newGroup] = useState<string | null>(null),
        [label, setLabel] = useState("");
    const [data, setData] = useState(initial),
        [view, setView] = useState("home"),
        [fold, setFold] = useState<string[]>([]),
        [selected, select] = useState(""),
        [draft, setDraft] = useState<Task | null>(null),
        [search, find] = useState(""),
        [now, time] = useState(new Date()),
        [error, fail] = useState(false),
        [notice, msg] = useState("");
    const { tasks, projects, areas } = data,
        d = derive(tasks, projects, areas, now),
        day = iso(now);
    const project = (t: Task) => projects.find((p) => p.id === t.projectId);
    const area = (t: Task) =>
        areas.find((a) => a.id === (project(t)?.areaId || t.areaId));
    const active = tasks.filter((t) => t.status !== "done" && !t.deletedAt);
    const toggle = (id: string) =>
        setFold((f) =>
            f.includes(id) ? f.filter((k) => k !== id) : [...f, id],
        );
    const open = (id: string) => {
        setView(id);
        find("");
        select("");
        setDraft(null);
    };
    const edit = (t: Task) => {
        setDraft({ ...t });
        msg("");
    };
    function add() {
        const p = projects.find((p) => p.id === view),
            isTeam = view === "team";
        const stamp = new Date().toISOString();
        edit({
            id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join(
                "-",
            ),
            title: "",
            tags: isTeam ? ["跟进"] : [],
            contexts: [],
            status:
                view === "inbox"
                    ? "inbox"
                    : view === "waiting"
                      ? "waiting"
                      : view === "someday"
                        ? "someday"
                        : "next",
            createdAt: stamp,
            updatedAt: stamp,
            projectId: p?.id,
            areaId: p?.areaId || areas.find((a) => a.id === view)?.id,
            dueDate: view === "home" || isTeam ? day : undefined,
        });
    }
    useEffect(() => {
        const tick = setInterval(() => time(new Date()), 30000);
        const err = () => fail(true);
        window.addEventListener("saveerror", err);
        return () => {
            clearInterval(tick);
            window.removeEventListener("saveerror", err);
        };
    }, []);
    useEffect(() => {
        if (w.webkit?.messageHandlers?.save)
            w.webkit.messageHandlers.save.postMessage(JSON.stringify(data));
    }, [data]);
    useEffect(() => {
        if (!notice) return;
        const t = setTimeout(() => msg(""), 3500);
        return () => clearTimeout(t);
    }, [notice]);
    const nav: [string, string, any, Task[]][] = [
        ["home", "今天", Sun, [...d.focus, ...d.today, ...d.team]],
        ["inbox", "收集箱", Inbox, d.inbox],
        ["first", "项目首行动", Layers, d.first],
        ["next", "下一步行动", ListChecks, d.next],
        ["team", "团队跟进", Users, d.team],
        ["waiting", "等待中", Clock3, d.waiting],
        [
            "someday",
            "将来 / 也许",
            Archive,
            active.filter((t) => t.status === "someday"),
        ],
        ["all", "全部未完成", Grid2X2, active],
        ["done", "已完成", CheckCheck, d.done],
    ];
    const current = nav.find((n) => n[0] === view);
    const query = search.trim().toLowerCase();
    const results = query
        ? tasks.filter((t) =>
              [
                  t.title,
                  project(t)?.title,
                  area(t)?.name,
                  t.assignedTo,
                  t.description,
                  ...t.tags,
              ]
                  .join(" ")
                  .toLowerCase()
                  .includes(query),
          )
        : (current?.[3] ??
          active.filter((t) => t.projectId === view || area(t)?.id === view));
    const home = view === "home" && !query;
    const heading = query
        ? "搜索结果"
        : current?.[1] ||
          projects.find((p) => p.id === view)?.title ||
          areas.find((a) => a.id === view)?.name;
    function put(t: Task) {
        const item = { ...t, updatedAt: new Date().toISOString() };
        const list = tasks.some((x) => x.id === t.id)
            ? tasks.map((x) => (x.id === t.id ? item : x))
            : [...tasks, item];
        setData({ ...data, tasks: list });
    }
    function star(t: Task) {
        if (!t.isFocusedToday && d.focus.length >= 3) {
            msg("今日焦点已满，请先取消一项。");
            return;
        }
        if (!t.isFocusedToday && !d.next.some((x) => x.id === t.id)) {
            msg("只有当前可执行的个人行动可以加入焦点。");
            return;
        }
        put({ ...t, isFocusedToday: !t.isFocusedToday });
    }
    function complete(t: Task) {
        const done = t.status === "done";
        const old = (t as any).zPrevious;
        put({
            ...t,
            zPrevious: done ? undefined : t.status,
            status: done ? old || "next" : "done",
            isFocusedToday: false,
            completedAt: done ? undefined : new Date().toISOString(),
        } as Task);
        msg(done ? "已恢复任务" : "已完成，可在「已完成」中恢复");
    }
    useEffect(() => {
        function keys(e: KeyboardEvent) {
            if (e.key === "Escape") {
                if (create !== null) newGroup(null);
                else if (draft) setDraft(null);
                else find("");
                return;
            }
            if (draft || create !== null) return;
            if (e.metaKey && e.key === "n") {
                e.preventDefault();
                add();
                return;
            }
            if (e.metaKey && e.key === "f") {
                e.preventDefault();
                document.querySelector<HTMLInputElement>("#search")?.focus();
                return;
            }
            if ((e.target as Element)?.matches("input,textarea,select")) return;
            const list = home ? [...d.focus, ...d.today, ...d.team] : results;
            const i = list.findIndex((t) => t.id === selected);
            if (e.key === "Enter" && i >= 0) {
                e.preventDefault();
                edit(list[i]);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const t =
                    list[
                        Math.max(
                            0,
                            Math.min(
                                list.length - 1,
                                i + (e.key === "ArrowDown" ? 1 : -1),
                            ),
                        )
                    ];
                if (t) {
                    select(t.id);
                    document
                        .getElementById(t.id)
                        ?.scrollIntoView({ block: "nearest" });
                }
            }
        }
        window.addEventListener("keydown", keys);
        return () => window.removeEventListener("keydown", keys);
    });
    function row(t: Task) {
        const a = area(t),
            p = project(t),
            due = t.dueDate?.slice(0, 10),
            done = t.status === "done";
        return (
            <div
                id={t.id}
                key={t.id}
                className={
                    "task-row " +
                    (selected === t.id ? "selected " : "") +
                    (done ? "done" : "")
                }
                onClick={() => select(t.id)}
                onDoubleClick={() => edit(t)}
            >
                <button
                    className="circle"
                    aria-label={done ? "恢复" : "完成"}
                    onClick={(e) => {
                        e.stopPropagation();
                        complete(t);
                    }}
                >
                    {done && <Check size={12} />}
                </button>
                <button
                    className="title"
                    title={t.title}
                    onClick={() => edit(t)}
                >
                    {t.title}
                </button>
                <span className="owner">{team(t) ? t.assignedTo : ""}</span>
                <span className="project" title={p?.title || a?.name}>
                    {p?.title || "—"}
                </span>
                <span className="area">
                    <i style={{ background: a?.color }} />
                    {a?.name || "未归类"}
                </span>
                <span
                    title={
                        due
                            ? "截止 " + due
                            : t.startTime
                              ? "开始 " + t.startTime
                              : ""
                    }
                    className={
                        "date " +
                        (due && due < day && !done
                            ? "late"
                            : due === day
                              ? "due"
                              : "")
                    }
                >
                    {due
                        ? due === day
                            ? "今天"
                            : due.slice(5).replace("-", "/")
                        : t.startTime
                          ? "始 " + t.startTime.slice(5, 10)
                          : "—"}
                </span>
                <button
                    className="star"
                    aria-label={t.isFocusedToday ? "移出焦点" : "加入焦点"}
                    onClick={() => star(t)}
                    disabled={done || team(t) || t.status !== "next"}
                >
                    <Star
                        size={15}
                        fill={t.isFocusedToday ? "#f7b632" : "none"}
                        color={t.isFocusedToday ? "#eea914" : "currentColor"}
                    />
                </button>
            </div>
        );
    }
    function group(
        id: string,
        label: string,
        I: any,
        color: string,
        list: Task[],
        empty: string,
    ) {
        const closed = fold.includes(id);
        return (
            <section key={id} data-group={id}>
                <button className="section" onClick={() => toggle(id)}>
                    {icon(I, color)}
                    {label}
                    <small>
                        {list.length}
                        {id === "focus" ? "/3" : ""}
                    </small>
                    {icon(closed ? ChevronRight : ChevronDown)}
                </button>
                {!closed &&
                    (list.length ? (
                        list.map(row)
                    ) : (
                        <div className="empty">{empty}</div>
                    ))}
            </section>
        );
    }
    const patch = (x: Partial<Task>) =>
        setDraft((t) => (t ? { ...t, ...x } : null));
    return (
        <div className="layout">
            <aside>
                <div className="brand">
                    <b>Z</b>Mindwtr Z<em>1.0</em>
                </div>
                <button className="new" onClick={add}>
                    {icon(Plus)}新建任务<kbd>⌘ N</kbd>
                </button>
                <div className="scroll">
                    {nav.map(([id, label, I, list]) => (
                        <button
                            key={id}
                            className={view === id && !query ? "on" : ""}
                            onClick={() => open(id)}
                        >
                            {icon(I)}
                            {label}
                            <small>{list.length}</small>
                        </button>
                    ))}
                    <h4>
                        领域与项目
                        <button
                            title="添加领域"
                            aria-label="添加领域"
                            onClick={() => {
                                setLabel("");
                                newGroup("");
                            }}
                        >
                            {icon(Plus)}
                        </button>
                    </h4>
                    {areas.map((a) => (
                        <div key={a.id} className="tree">
                            <div>
                                <button
                                    aria-label={"折叠" + a.name}
                                    onClick={() => toggle(a.id)}
                                >
                                    {icon(
                                        fold.includes(a.id)
                                            ? ChevronRight
                                            : ChevronDown,
                                    )}
                                </button>
                                <button
                                    className={view === a.id ? "on" : ""}
                                    onClick={() => open(a.id)}
                                >
                                    <i style={{ background: a.color }} />
                                    {a.name}
                                </button>
                                <button
                                    className="project-add"
                                    title={"新建项目 · " + a.name}
                                    onClick={() => {
                                        setLabel("");
                                        newGroup(a.id);
                                    }}
                                >
                                    {icon(Plus)}
                                </button>
                            </div>
                            {!fold.includes(a.id) &&
                                projects
                                    .filter((p) => p.areaId === a.id)
                                    .map((p) => (
                                        <button
                                            key={p.id}
                                            className={
                                                "child " +
                                                (view === p.id ? "on" : "")
                                            }
                                            onClick={() => open(p.id)}
                                        >
                                            {icon(Folder)}
                                            <span>{p.title}</span>
                                            <small>
                                                {
                                                    active.filter(
                                                        (t) =>
                                                            t.projectId ===
                                                            p.id,
                                                    ).length
                                                }
                                            </small>
                                        </button>
                                    ))}
                        </div>
                    ))}
                </div>
                <footer>{icon(HardDrive)}独立测试库 · 同步关闭</footer>
            </aside>
            <main>
                <header>
                    <div>
                        <h1>{heading}</h1>
                        <p>
                            {home
                                ? now.toLocaleDateString("zh-CN", {
                                      month: "long",
                                      day: "numeric",
                                      weekday: "long",
                                  }) +
                                  "　·　" +
                                  results.length +
                                  " 项安排"
                                : view === "first" && !query
                                  ? "每个活跃项目的首个可执行个人行动"
                                  : results.length + " 项任务"}
                        </p>
                    </div>
                    <label className="search">
                        {icon(Search)}
                        <input
                            id="search"
                            placeholder="搜索任务或项目"
                            value={search}
                            onChange={(e) => find(e.target.value)}
                        />
                        {search ? (
                            <button onClick={() => find("")}>{icon(X)}</button>
                        ) : (
                            <kbd>⌘ F</kbd>
                        )}
                    </label>
                </header>
                {error && (
                    <div role="alert">
                        保存失败，请勿关闭窗口，检查测试库的写入权限。
                    </div>
                )}
                <div className="cols">
                    <span>任务</span>
                    <span>负责人</span>
                    <span>项目</span>
                    <span>领域</span>
                    <span>日期</span>
                    <span />
                </div>
                {home ? (
                    <>
                        {group(
                            "focus",
                            "今日焦点",
                            Star,
                            "#e29b16",
                            d.focus,
                            "点亮任务右侧的星标，最多选择三项",
                        )}
                        {group(
                            "today",
                            "今日待办",
                            CalendarDays,
                            "#3974dc",
                            d.today,
                            "今天没有其他待办",
                        )}
                        {group(
                            "team",
                            "团队跟进",
                            Users,
                            "#109583",
                            d.team,
                            "今天没有到期的团队跟进",
                        )}
                        <button className="jump" onClick={() => open("first")}>
                            {icon(Layers)}项目首行动{" "}
                            <small>{d.first.length}</small>
                            <ArrowUpRight size={16} />
                        </button>
                    </>
                ) : (
                    group(
                        "list-" + view,
                        query ? "匹配项" : heading!,
                        current?.[2] || Folder,
                        "#4976c8",
                        results,
                        "暂无任务",
                    )
                )}
            </main>
            {create !== null && (
                <div className="veil">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const name = label.trim();
                            if (!name) return;
                            const stamp = new Date().toISOString(),
                                id = "z-" + Date.now();
                            const base = {
                                id,
                                createdAt: stamp,
                                updatedAt: stamp,
                            };
                            if (create) {
                                const color =
                                    areas.find((a) => a.id === create)?.color ||
                                    "#4683d4";
                                setData({
                                    ...data,
                                    projects: [
                                        ...projects,
                                        {
                                            ...base,
                                            title: name,
                                            areaId: create,
                                            color,
                                            status: "active",
                                            order: projects.length,
                                            tagIds: [],
                                        },
                                    ],
                                });
                                setFold((f) => f.filter((i) => i !== create));
                            } else
                                setData({
                                    ...data,
                                    areas: [
                                        ...areas,
                                        {
                                            ...base,
                                            name,
                                            order: areas.length,
                                            color: [
                                                "#4786db",
                                                "#1b998c",
                                                "#db6f53",
                                            ][areas.length % 3],
                                        },
                                    ],
                                });
                            newGroup(null);
                            open(id);
                        }}
                    >
                        <h2>
                            {create ? "新建项目" : "添加领域"}
                            <button
                                type="button"
                                onClick={() => newGroup(null)}
                            >
                                {icon(X)}
                            </button>
                        </h2>
                        <label>
                            名称
                            <input
                                required
                                autoFocus
                                value={label}
                                onChange={(e) => setLabel(e.target.value)}
                            />
                        </label>
                        <button type="submit" className="new">
                            创建
                        </button>
                    </form>
                </div>
            )}
            {draft && (
                <div
                    className="veil"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) setDraft(null);
                    }}
                >
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!draft.title.trim()) return;
                            const t = { ...draft, title: draft.title.trim() };
                            if (
                                t.status !== "next" ||
                                team(t) ||
                                (t.startTime && t.startTime > day)
                            )
                                t.isFocusedToday = false;
                            put(t);
                            setDraft(null);
                            msg("已保存到独立测试库");
                        }}
                    >
                        <h2>
                            {icon(PanelRight)}
                            {tasks.some((t) => t.id === draft.id)
                                ? "任务详情"
                                : "新建任务"}
                            <button
                                type="button"
                                onClick={() => setDraft(null)}
                            >
                                {icon(X)}
                            </button>
                        </h2>
                        <label>
                            任务名称
                            <input
                                required
                                autoFocus
                                placeholder="要做什么？"
                                value={draft.title}
                                onChange={(e) =>
                                    patch({ title: e.target.value })
                                }
                            />
                        </label>
                        <label>
                            归属
                            <select
                                value={draft.projectId || draft.areaId || ""}
                                onChange={(e) => {
                                    const p = projects.find(
                                        (p) => p.id === e.target.value,
                                    );
                                    patch({
                                        projectId: p?.id,
                                        areaId:
                                            p?.areaId ||
                                            e.target.value ||
                                            undefined,
                                    });
                                }}
                            >
                                <option value="">未归类</option>
                                {areas.map((a) => (
                                    <optgroup label={a.name} key={a.id}>
                                        <option value={a.id}>
                                            {a.name} · 无项目
                                        </option>
                                        {projects
                                            .filter((p) => p.areaId === a.id)
                                            .map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.title}
                                                </option>
                                            ))}
                                    </optgroup>
                                ))}
                            </select>
                        </label>
                        <label>
                            状态
                            <select
                                disabled={draft.status === "done"}
                                value={draft.status}
                                onChange={(e) =>
                                    patch({
                                        status: e.target
                                            .value as Task["status"],
                                    })
                                }
                            >
                                {Object.entries(names).map(([s, name]) => (
                                    <option
                                        disabled={s === "done"}
                                        key={s}
                                        value={s}
                                    >
                                        {name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <div className="dates">
                            {(["startTime", "dueDate"] as const).map((k) => (
                                <label key={k}>
                                    {k === "startTime" ? "开始" : "截止"}
                                    <input
                                        type="date"
                                        value={draft[k]?.slice(0, 10) || ""}
                                        onChange={(e) =>
                                            patch({
                                                [k]:
                                                    e.target.value || undefined,
                                            })
                                        }
                                    />
                                </label>
                            ))}
                        </div>
                        <label className="check">
                            <input
                                type="checkbox"
                                checked={team(draft)}
                                onChange={(e) =>
                                    patch({
                                        assignedTo: e.target.checked
                                            ? draft.assignedTo
                                            : undefined,
                                        tags: e.target.checked
                                            ? [...draft.tags, "跟进"]
                                            : draft.tags.filter(
                                                  (x) =>
                                                      ![
                                                          "跟进",
                                                          "#跟进",
                                                      ].includes(x),
                                              ),
                                    })
                                }
                            />
                            团队跟进
                        </label>
                        {team(draft) && (
                            <label>
                                负责人
                                <input
                                    value={draft.assignedTo || ""}
                                    onChange={(e) =>
                                        patch({ assignedTo: e.target.value })
                                    }
                                />
                            </label>
                        )}
                        <label>
                            备注
                            <textarea
                                rows={4}
                                value={draft.description || ""}
                                onChange={(e) =>
                                    patch({ description: e.target.value })
                                }
                            />
                        </label>
                        <button className="new" type="submit">
                            保存任务
                        </button>
                    </form>
                </div>
            )}
            {notice && <div className="notice">{notice}</div>}
        </div>
    );
}
createRoot(document.getElementById("root")!).render(<App />);
