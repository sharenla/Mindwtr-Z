// 仅在临时浏览器上下文内运行。请求只能读取本地构建产物。
const { chromium } = require("../z-mac/deps/node_modules/playwright");
const fs = require("node:fs"),
    path = require("node:path"),
    assert = require("node:assert/strict");
const base = path.resolve(__dirname, "../apps/desktop/dist");
const { seed } = require("../apps/desktop/src/z/seed.ts");
(async () => {
    const b = await chromium.launch({
        executablePath:
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    });
    try {
        const p = await b.newPage({
            viewport: { width: 1270, height: 840 },
            locale: "zh-CN",
            // Its requests skip the route below and would reach a preview server on this port.
            serviceWorkers: "block",
        });
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message.slice(0, 100)));
        await p.route("**/*", async (r) => {
            const u = new URL(r.request().url()),
                f = path.resolve(
                    base,
                    "." + (u.pathname === "/" ? "/index.html" : u.pathname),
                );
            if (
                u.origin !== "http://localhost:5173" ||
                !f.startsWith(base + "/") ||
                !fs.existsSync(f)
            )
                return r.abort();
            await r.fulfill({ path: f });
        });
        // Never load an installed profile. Reuse the fictional studio from the demo.
        const data = {
            ...seed(new Date()),
            sections: [],
            settings: { language: "zh", features: { priorities: true } },
        };
        data.tasks[0].description = "确认本周的配色方案";
        await p.addInitScript((d) => {
            if (!localStorage.getItem("mindwtr-data"))
                localStorage.setItem("mindwtr-data", JSON.stringify(d));
        }, data);
        p.setDefaultTimeout(4500);
        await p.goto("http://localhost:5173/");
        await p.waitForTimeout(1300);
        console.log(
            "heading",
            await p
                .locator("h1")
                .allTextContents()
                .then((x) =>
                    x.map((t) =>
                        ["今日工作台", "Mindwtr Z", "Mindwtr"].includes(t)
                            ? t
                            : "other",
                    ),
                ),
            errors,
        );
        const groups = p.locator(".z-dashboard__section");
        assert.equal(await groups.count(), 4);
        const rows = p.locator(".z-dashboard [data-task-id]");
        console.log(
            "today",
            await groups.locator(".z-dashboard__count").allTextContents(),
            "heights",
            await rows.evaluateAll((xs) => xs.map((x) => x.offsetHeight)),
        );
        const ids = await rows.evaluateAll((xs) =>
            xs.map((x) => x.dataset.taskId),
        );
        assert.equal(ids.length, new Set(ids).size);
        const rootSize = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
        const scale = rootSize / 16;
        const measure = (row) => row.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const title = el.querySelector(".task-item-display__title").getBoundingClientRect();
            const meta = el.querySelector(".task-item-display__summary, .task-item-display__metadata");
            const note = el.querySelector(".task-item-display__details > .select-text");
            return {
                height: box.height,
                titleCenter: title.top + title.height / 2 - box.top,
                metaHeight: meta?.offsetHeight,
                noteHeight: note?.offsetHeight,
                addItemHeight: el.querySelector("[data-task-checklist-add]")?.offsetHeight ?? 0,
            };
        });
        const closed = await measure(rows.first());
        assert.ok(Math.abs(closed.height - 47 * scale) <= 1, "标题和元数据两行应为 47px");
        assert.ok(Math.abs(closed.titleCenter - 15 * scale) <= 1, "标题应与完成按钮居中对齐");
        await p.setViewportSize({ width: 700, height: 840 });
        await p.evaluate(() => document.documentElement.style.setProperty("font-size", "20px"));
        await p.waitForFunction(() => window.innerWidth === 700);
        assert.ok(await rows.evaluateAll((xs) => xs.every((x) => x.scrollWidth <= x.clientWidth)), "大字号任务行横向溢出");
        await p.evaluate((size) => document.documentElement.style.fontSize = size, rootSize + "px");
        await p.setViewportSize({ width: 1270, height: 840 });
        const toggles = rows.locator("[data-task-view-toggle]");
        const expanded = rows.locator('[data-task-view-toggle][aria-expanded="true"]');
        await p.emulateMedia({ reducedMotion: "no-preference" });
        const trackMotion = () => rows.evaluateAll((els) => {
            const pair = els.slice(0, 2);
            const frames = [];
            window.previewFrames = frames;
            const sample = () => {
                frames.push(pair.map((el) => el.getBoundingClientRect().height));
                if (window.previewFrames === frames && frames.length < 240) requestAnimationFrame(sample);
            };
            sample();
        });
        const finishMotion = async () => {
            await rows.evaluateAll((els) => Promise.all(els.slice(0, 2).flatMap(
                el => el.getAnimations().map(animation => animation.finished.catch(() => {})),
            )));
            return p.evaluate(() => {
                const frames = window.previewFrames;
                delete window.previewFrames;
                return frames;
            });
        };
        await trackMotion();
        await toggles.first().click();
        await expanded.first().waitFor();
        const opening = await finishMotion();
        const opened = await measure(rows.first());
        const between = (h) => h > closed.height && h < opened.height;
        assert.ok(opening.some(([h]) => between(h)), "展开缺少中间帧");
        console.log("任务行尺寸", { closed, opened });
        assert.ok(Math.abs(opened.titleCenter - closed.titleCenter) <= 1, "展开时标题不应跳动");
        if (opened.metaHeight === 16 * scale && opened.noteHeight === 15 * scale) {
            // 上游 v1.4.1 起，展开的任务末尾有一行「添加条目」：行高 20px，上方留 2px。
            assert.equal(opened.addItemHeight, 20 * scale, "添加条目应为 20px 的紧凑行");
            assert.ok(Math.abs(opened.height - 84 * scale) <= 1, "展开一行备注和添加条目后应为 84px");
        }
        await trackMotion();
        await rows.nth(1).click({ position: { x: 3, y: 10 } });
        await rows.nth(1).locator('[data-task-view-toggle][aria-expanded="true"]').waitFor();
        const switching = await finishMotion();
        assert.ok(switching.some(([a, b]) => between(a) && b > closed.height), "两条任务应同步收展");
        console.log("切换帧", switching.filter(([a]) => between(a)).map(pair => pair.map(Math.round)));
        assert.equal(await expanded.count(), 1);
        await toggles.nth(1).click();
        await expanded.first().waitFor({ state: "hidden" });
        await finishMotion();
        await toggles.first().dblclick();
        await p.getByRole("dialog").first().waitFor();
        await p.keyboard.press("Escape");
        await p.getByRole("dialog").first().waitFor({ state: "hidden" });
        assert.equal(await expanded.count(), 0);
        await p.emulateMedia({ reducedMotion: "reduce" });
        await toggles.first().click();
        await expanded.first().waitFor();
        assert.equal(await rows.first().evaluate(el => el.getAnimations().some(
            animation => animation.effect.getKeyframes().some(frame => frame.height),
        )), false, "减少动态效果模式下不应有行高动画");
        await toggles.first().click();
        await expanded.first().waitFor({ state: "hidden" });
        await p.emulateMedia({ reducedMotion: "no-preference" });
        console.log("PASS 逐帧展开、同步切换、收起、双击编辑、减少动态效果");
        const click = (t) =>
            p.getByRole("button", { name: t, exact: true }).first().click();
        await p.locator('[data-sidebar-item][data-view="agenda"]').click();
        const focus = p.getByTestId("todays-focus-section").locator(".z-dashboard__rows > *").first();
        const checkFocusFrame = async () => {
            const frame = await focus.evaluate(async (el) => {
                const row = el.querySelector("[data-task-id]");
                await Promise.all(row.getAnimations().map(animation => animation.finished));
                const outer = getComputedStyle(el);
                const inner = getComputedStyle(row);
                const ring = row.querySelector("[data-priority-ring]");
                const circle = ring.querySelector("svg").getBoundingClientRect();
                const title = row.querySelector(".task-item-display__title").getBoundingClientRect();
                return {
                    shadow: inner.boxShadow,
                    frame: [outer.borderTopWidth, outer.backgroundColor],
                    fill: parseFloat(inner.borderRadius),
                    ring: getComputedStyle(ring.querySelector("svg")).color,
                    target: ring.offsetHeight,
                    offset: circle.top + circle.height / 2 - title.top - title.height / 2,
                };
            });
            assert.equal(frame.shadow, "none", "今日焦点不叠加内框");
            assert.deepEqual(frame.frame, ["0px", "rgba(0, 0, 0, 0)"], "今日焦点的任务行外不应再有边框或底色");
            assert.equal(frame.fill, 6 * scale, "填充圆角应为 6px");
            assert.equal(frame.ring, "rgb(249, 115, 22)", "完成圆环应显示高优先级颜色");
            assert.equal(frame.target, 24 * scale, "完成按钮应保留 24px 点击区域");
            assert.ok(Math.abs(frame.offset) <= 1, "完成圆环应与标题居中对齐");
        };
        await focus.locator("[data-priority-ring]").waitFor();
        await checkFocusFrame();
        const ring = focus.locator("[data-priority-ring]");
        await ring.hover();
        const wash = await ring.evaluate(async (el) => {
            const svg = el.querySelector("svg");
            await Promise.all(svg.getAnimations({ subtree: true }).map(animation => animation.finished));
            const circle = getComputedStyle(svg.querySelector("circle"));
            return [circle.fill, circle.fillOpacity];
        });
        assert.deepEqual(wash, ["rgb(249, 115, 22)", "0.24"], "悬停时完成圆环应填充优先级颜色");
        const checkStar = async () => {
            const position = await focus.evaluate((el) => {
                const row = el.querySelector("[data-task-id]").getBoundingClientRect();
                const button = el.querySelector("[data-task-focus-toggle]").getBoundingClientRect();
                const star = el.querySelector("[data-task-focus-toggle] svg").getBoundingClientRect();
                return [row.right - button.right, button.top - row.top,
                    row.right - star.left - star.width / 2, star.top + star.height / 2 - row.top];
            });
            assert.deepEqual(position.map(Math.round), [8, 3, 20, 15], "星标及点击区域应固定在标题行右侧");
        };
        for (const width of [1270, 700]) {
            await p.setViewportSize({ width, height: 840 });
            await focus.locator("[data-task-focus-toggle]").hover();
            await checkStar();
            await focus.locator("[data-task-view-toggle]").click();
            await focus.locator(".task-item--z-expanded").waitFor();
            await checkStar();
            await checkFocusFrame();
            await checkStar();
            await focus.locator("[data-task-view-toggle]").click();
            await focus.locator(".task-item--z-row").waitFor();
            await checkFocusFrame();
            await checkStar();
        }
        await p.setViewportSize({ width: 1270, height: 840 });
        console.log("PASS 宽窄窗口星标和点击区域对齐");
        console.log("PASS 今日焦点单层边框、圆角和优先级圆环");
        await click("项目首行动");
        await p.locator("[data-mode=first]").waitFor();
        const first = await rows.evaluateAll((xs) =>
            xs.map((x) => x.dataset.taskId),
        );
        const projects = first.map(
            (id) => data.tasks.find((t) => t.id === id).projectId,
        );
        console.log("first", first.length);
        assert.ok(first.length > 0);
        assert.equal(new Set(projects).size, first.length);
        await click("团队跟进");
        await p.locator("[data-mode=team]").waitFor();
        console.log("team", await rows.count());
        await click("今日工作台");
        await p.locator("[data-mode=today]").waitFor();
        const selected = data.projects.find(
            (x) => x.status === "active" && !x.deletedAt,
        );
        await click(selected.title);
        await p.waitForFunction(() =>
            location.search.includes("view=projects"),
        );
        await p.waitForTimeout(400);
        assert.ok(
            (await p
                .locator("main")
                .getByText(selected.title, { exact: true })
                .count()) ||
                (await p
                    .locator("main")
                    .getByLabel(selected.title, { exact: true })
                    .count()) ||
                (await p
                    .locator("main")
                    .getByText(selected.title, { exact: false })
                    .count()),
        );
        await click("今日工作台");
        await rows.first().waitFor();
        const id = await rows.first().getAttribute("data-task-id");
        await rows
            .first()
            .locator(".task-item-display__leading button")
            .first()
            .click();
        await p.waitForFunction(
            (id) =>
                JSON.parse(localStorage.getItem("mindwtr-data")).tasks.some(
                    (t) => t.id === id && t.status === "done",
                ),
            id,
            { timeout: 5000 },
        );
        console.log("PASS 项目树、一次性浏览器副本内完成任务");
        assert.deepEqual(errors, []);
        console.log("PASS");
    } finally {
        await b.close();
    }
})().catch((e) => {
    console.error(e.message.slice(0, 300));
    process.exitCode = 1;
});
