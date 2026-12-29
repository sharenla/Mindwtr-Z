import { SyncConfigurationSection } from './sync/SyncConfigurationSection';
import { SyncEncryptionSection } from './sync/SyncEncryptionSection';
import { SyncStatusSection } from './sync/SyncStatusSection';
import type { SettingsSyncPageProps } from './sync/types';


export function SettingsSyncPage(props: SettingsSyncPageProps) {
    if (import.meta.env.MODE !== "test") return <section className="rounded-xl border p-5"><h2 className="font-semibold">独立测试库 · 同步已关闭</h2><p className="mt-2 text-sm text-muted-foreground">修改仅保存在本机的 Mindwtr Z Full 副本中，不会同步到官方版或其他设备。</p></section>;
    return (
        <div className="space-y-8">
            <SyncConfigurationSection {...props} />
            <SyncEncryptionSection t={props.t} encryption={props.encryption} />
            <SyncStatusSection {...props} />
        </div>
    );
}
