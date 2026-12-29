import type { Area, Project, Task } from "../../../../packages/core/src/types";

export function seed(now: Date): {
    tasks: Task[];
    projects: Project[];
    areas: Area[];
} {
    const day = (offset: number): string => {
        const date = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + offset,
        );
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const dateOfMonth = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${dateOfMonth}`;
    };
    const today = day(0);
    const createdAt = `${today}T09:00:00.000`;
    const areas: Area[] = [
        {
            id: "area-brand",
            name: "品牌设计",
            color: "#8b5cf6",
            icon: "✳",
            order: 0,
            createdAt,
            updatedAt: createdAt,
        },
        {
            id: "area-digital",
            name: "数字产品",
            color: "#06b6d4",
            icon: "◇",
            order: 1,
            createdAt,
            updatedAt: createdAt,
        },
        {
            id: "area-studio",
            name: "工作室运营",
            color: "#f59e0b",
            icon: "☼",
            order: 2,
            createdAt,
            updatedAt: createdAt,
        },
    ];
    const projectRows = [
        ["proj-lantern", "山岚茶品牌升级", "area-brand"],
        ["proj-museum", "城市记忆展览视觉", "area-brand"],
        ["proj-plant", "森屿植物订阅小程序", "area-digital"],
        ["proj-finance", "拾光记账体验优化", "area-digital"],
        ["proj-portfolio", "工作室作品集改版", "area-studio"],
        ["proj-open-day", "春季开放日策划", "area-studio"],
    ] as const;
    const projects: Project[] = projectRows.map(
        ([id, title, areaId], order) => ({
            id,
            title,
            status: "active",
            color: areas.find((area) => area.id === areaId)?.color ?? "#64748b",
            order,
            tagIds: [],
            areaId,
            areaTitle: areas.find((area) => area.id === areaId)?.name,
            createdAt,
            updatedAt: createdAt,
        }),
    );

    const tasks: Task[] = [];
    const add = (
        id: string,
        title: string,
        options: Partial<Task> = {},
    ): void => {
        tasks.push({
            id,
            title,
            status: "next",
            tags: [],
            contexts: ["工作室"],
            createdAt,
            updatedAt: createdAt,
            ...options,
        });
    };
    // 每个项目都有一项可执行的个人任务；前两项也进入今日焦点。
    add("task-lantern-moodboard", "整理山岚茶品牌情绪板", {
        projectId: "proj-lantern",
        areaId: "area-brand",
        isFocusedToday: true,
        priority: "high",
        timeEstimate: "1hr",
    });
    add("task-museum-map", "画出展览导视动线草图", {
        projectId: "proj-museum",
        areaId: "area-brand",
        isFocusedToday: true,
        priority: "high",
        timeEstimate: "30min",
    });
    add("task-plant-flow", "梳理植物订阅首次购买流程", {
        projectId: "proj-plant",
        areaId: "area-digital",
        priority: "medium",
        timeEstimate: "1hr",
    });
    add("task-finance-audit", "检查记账首页空状态文案", {
        projectId: "proj-finance",
        areaId: "area-digital",
        priority: "medium",
        timeEstimate: "30min",
    });
    add("task-portfolio-select", "挑选作品集首页案例图片", {
        projectId: "proj-portfolio",
        areaId: "area-studio",
        priority: "medium",
        timeEstimate: "30min",
    });
    add("task-open-day-invite", "写开放日邀请函初稿", {
        projectId: "proj-open-day",
        areaId: "area-studio",
        priority: "medium",
        timeEstimate: "30min",
    });

    // 个人日程：两项今天到期，另有一项昨天到期。
    add("task-send-proof", "发送茶罐标签校样给客户", {
        projectId: "proj-lantern",
        areaId: "area-brand",
        dueDate: today,
        priority: "urgent",
        timeEstimate: "15min",
    });
    add("task-review-invoice", "核对本月印刷报价单", {
        areaId: "area-studio",
        dueDate: today,
        priority: "high",
        timeEstimate: "15min",
    });
    add("task-book-studio", "预约下周产品拍摄场地", {
        areaId: "area-studio",
        dueDate: day(-1),
        priority: "high",
        timeEstimate: "10min",
    });

    // 团队跟进：今日检查三位协作者的交付进展。
    add("task-follow-illustration", "询问插画师主视觉草图进度", {
        projectId: "proj-museum",
        areaId: "area-brand",
        status: "next",
        tags: ["跟进"],
        dueDate: today,
        assignedTo: "林澄",
        timeEstimate: "5min",
    });
    add("task-follow-prototype", "确认前端交互原型联调情况", {
        projectId: "proj-plant",
        areaId: "area-digital",
        status: "next",
        tags: ["跟进"],
        dueDate: today,
        assignedTo: "周野",
        timeEstimate: "5min",
    });
    add("task-follow-print", "检查印厂打样寄出时间", {
        projectId: "proj-lantern",
        areaId: "area-brand",
        status: "next",
        tags: ["跟进"],
        dueDate: today,
        assignedTo: "陈师傅",
        timeEstimate: "5min",
    });

    // 未来、无日期、等待交付和收集箱事项。
    add("task-write-guidelines", "补充品牌字体使用规范", {
        projectId: "proj-lantern",
        areaId: "area-brand",
        dueDate: day(4),
        priority: "medium",
    });
    add("task-museum-caption", "校对展签中英文内容", {
        projectId: "proj-museum",
        areaId: "area-brand",
        dueDate: day(6),
        priority: "low",
    });
    add("task-plant-empty", "绘制订阅暂停状态插图", {
        projectId: "proj-plant",
        areaId: "area-digital",
        dueDate: day(3),
        priority: "medium",
    });
    add("task-finance-test", "邀请三位用户试用新版账单筛选", {
        projectId: "proj-finance",
        areaId: "area-digital",
        dueDate: day(8),
        priority: "medium",
    });
    add("task-portfolio-bio", "更新团队成员简介", {
        projectId: "proj-portfolio",
        areaId: "area-studio",
    });
    add("task-open-day-catering", "确认开放日茶歇菜单", {
        projectId: "proj-open-day",
        areaId: "area-studio",
        status: "waiting",
        tags: ["waiting"],
        dueDate: day(2),
        assignedTo: "阿禾",
    });
    add("task-inbox-stickers", "看看能否做一套工作室贴纸", {
        status: "inbox",
        tags: ["收集箱"],
        areaId: "area-studio",
    });
    add("task-someday-zine", "研究独立设计刊物的制作方式", {
        status: "someday",
        areaId: "area-brand",
        tags: ["灵感"],
    });

    return { tasks, projects, areas };
}
