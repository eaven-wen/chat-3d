"""Python 3，无需安装依赖。在本目录运行 python verify_stool.py。"""
import math,json
from pathlib import Path
base=Path(__file__).resolve().parent
def read(file):
    lines=(base/file).read_text(encoding="utf-8-sig").splitlines()
    return [tuple(map(float,s.split()[1:4])) for s in lines if s.startswith("v ")]
src=read("四脚凳.obj")
runs=("through","visible")
groups=[set(json.loads((base/(k+"-measurement.json")).read_text(encoding="utf-8-sig"))["selection"]["evaluated"]) for k in runs]
common=sorted(groups[0]&groups[1])
print("共同测量顶点（从 0 编号）",common)
def width(v):
    x=[v[i][0] for i in common]
    return max(x)-min(x)
assert len(common)==6 and all(44<=i<88 for i in common)
for name,g in zip(runs,groups):
    after=read(name+"-采用.obj")
    assert len(after)==len(src)==220
    distance=[math.dist(a,b) for a,b in zip(src,after)]
    # 该自制凳的左后腿和左前腿各有 44 个顶点，顺序来自原始 OBJ。
    moved=[sum(d>1e-6 for d in distance[i:i+44]) for i in [0,44]]
    print(name,"原测量点数",len(g),"共同点宽度",round(width(src),6),"→",round(width(after),6),"左后腿、左前腿移动点数",moved,"后腿最大位移",max(distance[:44]))
    assert abs(width(after)-.273)<1e-6
    assert moved==([16,16] if name=="through" else [0,8])

