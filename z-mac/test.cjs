const { chromium } = require("playwright"),
    assert = require("node:assert/strict");
(async () => {
    const browser = await chromium.launch({
        executablePath:
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        headless: true,
    });
    try {
        const p = await browser.newPage({
            viewport: { width: 1220, height: 800 },
        });
        const errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("request", (r) => {
            if (!r.url().startsWith("file:")) errors.push(r.url());
        });
        await p.addInitScript(() => {
            window.webkit = {
                messageHandlers: {
                    save: { postMessage: (s) => localStorage.setItem("z", s) },
                },
            };
            window.__Z_DATA__ = JSON.parse(localStorage.getItem("z"));
        });
        p.setDefaultTimeout(2500);
        await p.goto("file://" + __dirname + "/web/index.html");
        const rows = p.locator(".task-row"),
            click = (t) =>
                p
                    .locator("aside button")
                    .filter({ hasText: t })
                    .first()
                    .click();
        await rows.first().waitFor();
        await p.screenshot({ path: __dirname + "/dist/工作台.png" });
        assert.deepEqual(
            await p
                .locator("section")
                .evaluateAll((s) =>
                    s.map((x) => x.querySelectorAll(".task-row").length),
                ),
            [2, 3, 3],
        );
        assert.equal(await rows.first().evaluate((x) => x.offsetHeight), 36);
        assert.equal(await rows.locator(".project").count(), 8);
        assert.equal(await rows.locator(".area").count(), 8);
        assert.equal(
            await rows.getByText("下一步", { exact: true }).count(),
            0,
        );
        await click("项目首行动");
        assert.equal(await rows.count(), 6);
        assert.equal(
            new Set(await rows.locator(".project").allTextContents()).size,
            6,
        );
        await p.screenshot({ path: __dirname + "/dist/首行动.png" });
        await click("团队跟进");
        assert.equal(await rows.count(), 3);
        await click("山岚茶品牌升级");
        assert.ok((await rows.count()) > 1);
        await click("今天");
        await rows.nth(2).locator(".star").click();
        assert.equal(
            await p.locator("[data-group=focus] .task-row").count(),
            3,
        );
        await rows.nth(3).locator(".star").click();
        assert.equal(
            await p.locator("[data-group=focus] .task-row").count(),
            3,
        );
        await click("新建任务");
        await p.locator("input[required]").fill("Z 独立测试");
        await p.locator("button[type=submit]").click();
        await p.reload();
        await p.getByText("Z 独立测试", { exact: true }).waitFor();
        await rows.filter({ hasText: "Z 独立测试" }).locator(".circle").click();
        await click("已完成");
        assert.equal(await rows.count(), 1);
        await rows.first().locator(".circle").click();
        await click("今天");
        await p.locator("#search").fill("Z 独立测试");
        assert.equal(await rows.count(), 1);
        await rows.first().locator(".title").click();
        await p.locator("input[required]").fill("改名验证");
        await p.locator("button[type=submit]").click();
        await p.locator("#search").fill("改名验证");
        assert.equal(await rows.count(), 1);
        await p.setViewportSize({ width: 960, height: 650 });
        await p.locator("#search").fill("");
        assert.ok(
            await p
                .locator("main")
                .evaluate((e) => e.scrollWidth === e.clientWidth),
        );
        await p.locator('[aria-label="添加领域"]').click();
        await p.locator("input[required]").fill("展陈");
        await p.locator("button[type=submit]").click();
        await p.locator('[title="新建项目 · 展陈"]').focus();
        await p.locator('[title="新建项目 · 展陈"]').click();
        await p.locator("input[required]").fill("秋季展览");
        await p.locator("button[type=submit]").click();
        await click("新建任务");
        await p.locator("input[required]").fill("校对策展手册");
        await p.locator("button[type=submit]").click();
        await click("项目首行动");
        assert.equal(await rows.count(), 7);
        await rows
            .filter({ hasText: "校对策展手册" })
            .getByText("秋季展览")
            .waitFor();
        assert.deepEqual(errors, []);
        console.log(
            "PASS 工作台 2/3/3，36px 行高，归属、首行动、侧栏、团队、焦点限额、新增、重载、完成、恢复、搜索、编辑、窄窗、无网络请求",
        );
    } finally {
        await browser.close();
    }
})().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
