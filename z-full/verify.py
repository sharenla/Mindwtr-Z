"""只读比对独立测试库和首次导入快照，不访问官方版。"""
import json, sqlite3, pathlib
root=pathlib.Path.home()/'Library/Application Support/local.zane.mindwtrz.full'
data=json.loads((root/'source-snapshot.json').read_text())
db=sqlite3.connect((root/'data/mindwtr.db').as_uri()+'?mode=ro',uri=True)
assert db.execute('pragma quick_check').fetchone()==('ok',)
for table,fields in [('tasks','id title status projectId areaId dueDate startTime'),('projects','id title status areaId'),('areas','id name')]:
    cols=fields.split()
    records=db.execute(f"select {','.join(cols)} from {table} where deletedAt is null").fetchall()
    expected=[tuple(row.get(k) for k in cols) for row in data[table]]
    print(table,len(records),'expected',len(expected),'missing',len(set(expected)-set(records)),'additional',len(set(records)-set(expected)))
    assert set(records)==set(expected)
